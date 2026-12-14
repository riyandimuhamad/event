import { prisma, withOrgScope } from '@eventops/db';
import {
  Actor,
  RbacGuard,
  RequisitionStateMachine,
  RequisitionStatus,
  RequisitionPriority,
} from '@eventops/shared';
import { NotificationService } from './notification.service';
import { AuditLogger } from '@/lib/audit/audit-logger';

export interface CreateRequisitionInput {
  title: string;
  description?: string;
  fromDivisionId: string;
  toDivisionId: string;
  priority: RequisitionPriority;
  neededBy?: Date;
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    notes?: string;
  }>;
}

export class RequisitionService {
  public static async getRequisitions(
    actor: Actor,
    eventId: string,
    type: 'incoming' | 'outgoing' | 'all' = 'all'
  ) {
    const event = await prisma.event.findFirst({
      where: { id: eventId, organizationId: actor.organizationId },
    });
    if (!event) {
      throw new Error('FORBIDDEN');
    }

    if (!RbacGuard.can(actor, 'read', 'requisition', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const whereClause: Record<string, unknown> = withOrgScope(actor.organizationId, {
      eventId,
    });

    if (type === 'incoming' && actor.divisionId) {
      whereClause.toDivisionId = actor.divisionId;
    } else if (type === 'outgoing' && actor.divisionId) {
      whereClause.fromDivisionId = actor.divisionId;
    }

    return prisma.requisition.findMany({
      where: whereClause,
      include: {
        fromDivision: true,
        toDivision: true,
        requester: { select: { fullName: true, email: true } },
        approver: { select: { fullName: true, email: true } },
        items: true,
        events: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  public static async getRequisitionById(actor: Actor, id: string) {
    const req = await prisma.requisition.findFirst({
      where: withOrgScope(actor.organizationId, { id }),
      include: {
        fromDivision: true,
        toDivision: true,
        requester: true,
        approver: true,
        items: true,
        events: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!req) {
      throw new Error('NOT_FOUND');
    }

    const comments = await prisma.comment.findMany({
      where: { organizationId: actor.organizationId, entityType: 'Requisition', entityId: id },
      orderBy: { createdAt: 'asc' },
    });

    return { ...req, comments };
  }

  public static async createRequisition(
    actor: Actor,
    eventId: string,
    input: CreateRequisitionInput,
    submitImmediately = false
  ) {
    if (
      !RbacGuard.can(actor, 'write', 'requisition', {
        organizationId: actor.organizationId,
        eventId,
        divisionId: input.fromDivisionId,
      })
    ) {
      throw new Error('FORBIDDEN');
    }

    // Generate code REQ-XXXX
    const count = await prisma.requisition.count({ where: { eventId } });
    const code = `REQ-${(count + 1).toString().padStart(4, '0')}`;
    const initialStatus: RequisitionStatus = submitImmediately ? 'SUBMITTED' : 'DRAFT';

    return prisma.$transaction(async (tx) => {
      const created = await tx.requisition.create({
        data: {
          organizationId: actor.organizationId,
          eventId,
          code,
          title: input.title,
          description: input.description,
          fromDivisionId: input.fromDivisionId,
          toDivisionId: input.toDivisionId,
          priority: input.priority,
          neededBy: input.neededBy,
          status: initialStatus,
          requestedBy: actor.userId,
          items: {
            create: input.items.map((i) => ({
              name: i.name,
              quantity: i.quantity,
              unit: i.unit,
              notes: i.notes,
            })),
          },
        },
        include: { items: true },
      });

      await tx.requisitionEvent.create({
        data: {
          requisitionId: created.id,
          fromStatus: null,
          toStatus: initialStatus,
          actorId: actor.userId,
          reason: submitImmediately ? 'Diajukan langsung saat pembuatan.' : 'Dibuat sebagai draft.',
        },
      });

      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId,
          actorId: actor.userId,
          action: 'requisition.created',
          entityType: 'Requisition',
          entityId: created.id,
          after: { code, title: input.title, status: initialStatus, priority: input.priority },
        },
        tx
      );

      return created;
    }).then(async (created) => {
      if (created.status === 'SUBMITTED') {
        await RequisitionService.notifyTransition(actor, created, 'SUBMITTED');
      }
      return created;
    });
  }

  public static async transitionStatus(
    actor: Actor,
    id: string,
    targetStatus: RequisitionStatus,
    reason?: string
  ) {
    const req = await prisma.requisition.findFirst({
      where: withOrgScope(actor.organizationId, { id }),
      include: { fromDivision: true, toDivision: true },
    });

    if (!req) {
      throw new Error('NOT_FOUND');
    }

    const currentStatus = req.status as RequisitionStatus;

    // Check transition rules with RequisitionStateMachine
    const check = RequisitionStateMachine.canTransition(currentStatus, targetStatus, {
      actorId: actor.userId,
      actorDivisionId: actor.divisionId,
      isActorDivisionHead: actor.eventRole === 'DIVISION_HEAD',
      isEventManagerOrOwner: actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER',
      requestedBy: req.requestedBy,
      fromDivisionId: req.fromDivisionId,
      toDivisionId: req.toDivisionId,
      reason,
    });

    if (!check.valid) {
      const err = new Error(check.error);
      (err as unknown as { code: string }).code = check.errorCode || 'TRANSITION_ERROR';
      throw err;
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.requisition.update({
        where: { id: req.id },
        data: {
          status: targetStatus,
          approvedBy: targetStatus === 'APPROVED' ? actor.userId : req.approvedBy,
          version: { increment: 1 },
        },
      });

      await tx.requisitionEvent.create({
        data: {
          requisitionId: req.id,
          fromStatus: currentStatus,
          toStatus: targetStatus,
          actorId: actor.userId,
          reason,
        },
      });

      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId: req.eventId,
          actorId: actor.userId,
          action: `requisition.status_${targetStatus.toLowerCase()}`,
          entityType: 'Requisition',
          entityId: req.id,
          before: { status: currentStatus },
          after: { status: targetStatus, reason },
        },
        tx
      );

      return updated;
    });

    await RequisitionService.notifyTransition(actor, req, targetStatus, reason);
    return result;
  }

  private static async notifyTransition(
    actor: Actor,
    req: { id: string; eventId: string; code: string; title: string; requestedBy: string; fromDivisionId: string; toDivisionId: string },
    status: string,
    reason?: string
  ) {
    const link = await NotificationService.eventPath(actor.organizationId, req.eventId, `requisitions?open=${req.id}`);
    const label = `${req.code} · ${req.title}`;
    if (status === 'SUBMITTED') {
      await NotificationService.notify(
        await NotificationService.divisionHeads([req.toDivisionId]),
        { type: 'requisition.submitted', title: 'Kebutuhan baru masuk', body: label, link },
        actor.userId
      );
      return;
    }
    const titles: Record<string, string> = {
      APPROVED: 'Kebutuhan disetujui',
      REJECTED: 'Kebutuhan ditolak',
      IN_PROGRESS: 'Kebutuhan sedang dikerjakan',
      FULFILLED: 'Kebutuhan terpenuhi',
    };
    if (!titles[status]) return;
    await NotificationService.notify(
      [req.requestedBy, ...(await NotificationService.divisionHeads([req.fromDivisionId]))],
      { type: `requisition.${status.toLowerCase()}`, title: titles[status], body: reason ? `${label}. Alasan: ${reason}` : label, link },
      actor.userId
    );
  }

  public static async listComments(actor: Actor, requisitionId: string) {
    const req = await prisma.requisition.findFirst({ where: withOrgScope(actor.organizationId, { id: requisitionId }) });
    if (!req) throw new Error('NOT_FOUND');
    if (!RbacGuard.can(actor, 'read', 'requisition', { organizationId: actor.organizationId, eventId: req.eventId })) {
      throw new Error('FORBIDDEN');
    }
    const comments = await prisma.comment.findMany({
      where: { organizationId: actor.organizationId, entityType: 'Requisition', entityId: requisitionId, deletedAt: null },
      include: { author: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt, author: c.author }));
  }

  /** PRD M8: discussion thread on a requisition. Anyone who can read it may comment. */
  public static async addComment(actor: Actor, requisitionId: string, body: string) {
    const text = body.trim();
    if (text.length < 1) throw new Error('Komentar tidak boleh kosong');
    if (text.length > 2000) throw new Error('Komentar maksimal 2000 karakter');
    const req = await prisma.requisition.findFirst({ where: withOrgScope(actor.organizationId, { id: requisitionId }) });
    if (!req) throw new Error('NOT_FOUND');
    if (!RbacGuard.can(actor, 'read', 'requisition', { organizationId: actor.organizationId, eventId: req.eventId })) {
      throw new Error('FORBIDDEN');
    }
    const comment = await prisma.comment.create({
      data: { organizationId: actor.organizationId, entityType: 'Requisition', entityId: req.id, authorId: actor.userId, body: text },
      include: { author: { select: { id: true, fullName: true } } },
    });
    const link = await NotificationService.eventPath(actor.organizationId, req.eventId, `requisitions?open=${req.id}`);
    await NotificationService.notify(
      [req.requestedBy, ...(await NotificationService.divisionHeads([req.fromDivisionId, req.toDivisionId]))],
      { type: 'requisition.comment', title: `Komentar baru di ${req.code}`, body: text.slice(0, 140), link },
      actor.userId
    );
    return { id: comment.id, body: comment.body, createdAt: comment.createdAt, author: comment.author };
  }
}
