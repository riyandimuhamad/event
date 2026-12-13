import { prisma, withOrgScope } from '@eventops/db';
import { Actor, RbacGuard } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';

export class EventService {
  public static async getEventBySlug(actor: Actor, slug: string) {
    const event = await prisma.event.findFirst({
      where: withOrgScope(actor.organizationId, { slug, deletedAt: null }),
      include: {
        organization: true,
        phases: { orderBy: { startsAt: 'asc' } },
        divisions: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
      },
    });

    if (!event) throw new Error('NOT_FOUND');
    return event;
  }

  public static async getEventDashboard(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'read', 'event', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const event = await prisma.event.findFirst({
      where: withOrgScope(actor.organizationId, { id: eventId, deletedAt: null }),
      include: {
        phases: { orderBy: { startsAt: 'asc' } },
      },
    });

    if (!event) throw new Error('NOT_FOUND');

    // Aggregate counts
    const totalVolunteers = await prisma.volunteer.count({
      where: { eventId, deletedAt: null },
    });

    const checkedInVolunteers = await prisma.volunteer.count({
      where: { eventId, deletedAt: null, shifts: { some: { checkedInAt: { not: null } } } },
    });

    const requisitions = await prisma.requisition.findMany({
      where: { eventId },
      select: { status: true, priority: true },
    });

    const openRequisitionsCount = requisitions.filter(
      (r) => r.status !== 'CLOSED' && r.status !== 'REJECTED'
    ).length;

    const urgentRequisitionsCount = requisitions.filter(
      (r) => r.priority === 'URGENT' && r.status !== 'CLOSED'
    ).length;

    const slots = await prisma.consumptionSlot.findMany({
      where: { eventId },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        kind: true,
        label: true,
        startsAt: true,
        targetRecipients: true,
        servedCount: true,
      },
    });

    const totalMealsTarget = slots.reduce((acc, s) => acc + s.targetRecipients, 0);
    const totalMealsServed = slots.reduce((acc, s) => acc + s.servedCount, 0);

    const benefits = await prisma.benefit.findMany({
      where: { eventId, kind: 'FEE' },
      select: { status: true, amount: true },
    });

    const totalFeesCount = benefits.length;
    const paidFeesCount = benefits.filter((b) => b.status === 'PAID').length;

    const auditLogs = await prisma.auditLog.findMany({
      where: { organizationId: actor.organizationId, eventId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    const actorIds = Array.from(new Set(auditLogs.map((l) => l.actorId).filter((x): x is string => !!x)));
    const actors = actorIds.length
      ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } })
      : [];
    const actorNames = new Map(actors.map((a) => [a.id, a.fullName]));

    const requisitionsByStatus = requisitions.reduce<Record<string, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});

    const pendingVolunteers = await prisma.volunteer.count({
      where: { eventId, deletedAt: null, registrationStatus: 'PENDING' },
    });

    const divisions = await prisma.division.findMany({
      where: { eventId, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        code: true,
        headUser: { select: { fullName: true } },
        _count: {
          select: {
            volunteers: { where: { deletedAt: null } },
            committeeMembers: { where: { deletedAt: null } },
          },
        },
      },
    });

    const upcomingShows = await prisma.talentShow.findMany({
      where: { talent: { eventId }, endsAt: { gte: new Date() } },
      orderBy: { startsAt: 'asc' },
      take: 4,
      select: { id: true, stageName: true, startsAt: true, endsAt: true, talent: { select: { name: true } } },
    });

    return {
      event,
      metrics: {
        totalVolunteers,
        pendingVolunteers,
        checkedInVolunteers,
        attendancePercentage: totalVolunteers > 0 ? Math.round((checkedInVolunteers / totalVolunteers) * 100) : 0,
        totalRequisitions: requisitions.length,
        openRequisitionsCount,
        urgentRequisitionsCount,
        totalMealsTarget,
        totalMealsServed,
        mealPercentage: totalMealsTarget > 0 ? Math.round((totalMealsServed / totalMealsTarget) * 100) : 0,
        totalFeesCount,
        paidFeesCount,
        feePercentage: totalFeesCount > 0 ? Math.round((paidFeesCount / totalFeesCount) * 100) : 0,
      },
      slots,
      requisitionsByStatus,
      divisions: divisions.map((d) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        headName: d.headUser?.fullName ?? null,
        volunteers: d._count.volunteers,
        committee: d._count.committeeMembers,
      })),
      upcomingShows,
      auditLogs: auditLogs.map((l) => ({
        id: l.id.toString(),
        action: l.action,
        entityType: l.entityType,
        createdAt: l.createdAt,
        actorName: l.actorId ? actorNames.get(l.actorId) ?? null : null,
        after: l.after,
      })),
    };
  }

  public static async getEvents(actor: Actor) {
    return prisma.event.findMany({
      where: withOrgScope(actor.organizationId, { deletedAt: null }),
      include: {
        organization: true,
        divisions: { where: { deletedAt: null } },
        volunteers: { where: { deletedAt: null } },
        committeeMembers: { where: { deletedAt: null } },
        shifts: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  public static async createEvent(
    actor: Actor,
    data: {
      name: string;
      slug?: string;
      description?: string;
      venueName?: string;
      venueAddress?: string;
      startsAt: string;
      endsAt: string;
      expectedAttendees?: number;
      currentPhase?: string;
    }
  ) {
    if (actor.orgRole !== 'OWNER' && actor.orgRole !== 'ADMIN') {
      throw new Error('FORBIDDEN');
    }

    const startsAt = new Date(data.startsAt);
    const endsAt = new Date(data.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new Error('Tanggal mulai dan selesai wajib diisi dengan format yang benar');
    }
    if (endsAt <= startsAt) {
      throw new Error('Tanggal selesai harus setelah tanggal mulai');
    }

    const baseSlug =
      (data.slug || data.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'event';
    let generatedSlug = baseSlug;
    for (
      let i = 2;
      await prisma.event.findFirst({ where: { organizationId: actor.organizationId, slug: generatedSlug } });
      i++
    ) {
      generatedSlug = `${baseSlug}-${i}`;
    }

    const event = await prisma.event.create({
      data: {
        organizationId: actor.organizationId,
        name: data.name,
        slug: generatedSlug,
        description: data.description || null,
        venueName: data.venueName || null,
        venueAddress: data.venueAddress || null,
        startsAt,
        endsAt,
        status: 'ACTIVE',
        currentPhase: data.currentPhase || 'PRE_EVENT',
        expectedAttendees: data.expectedAttendees ? Number(data.expectedAttendees) : null,
      },
      include: {
        organization: true,
        divisions: true,
        volunteers: true,
        committeeMembers: true,
        shifts: true,
      },
    });

    await prisma.eventPhase.createMany({
      data: [
        {
          eventId: event.id,
          phase: 'PRE_EVENT',
          title: 'Pra-Event & Persiapan Logistik',
          startsAt: new Date(startsAt.getTime() - 7 * 24 * 60 * 60 * 1000),
          endsAt: startsAt,
          status: 'ACTIVE',
        },
        {
          eventId: event.id,
          phase: 'DAY_OF',
          title: 'Operasional Hari H',
          startsAt,
          endsAt,
          status: 'PLANNED',
        },
        {
          eventId: event.id,
          phase: 'POST_EVENT',
          title: 'Pasca-Event & Distribusi Benefit',
          startsAt: endsAt,
          endsAt: new Date(endsAt.getTime() + 7 * 24 * 60 * 60 * 1000),
          status: 'PLANNED',
        },
      ],
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: event.id,
      actorId: actor.userId,
      action: 'event.created',
      entityType: 'Event',
      entityId: event.id,
      after: { name: event.name, startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString() },
    });

    return event;
  }

  public static async updateEvent(
    actor: Actor,
    eventId: string,
    data: {
      name?: string;
      description?: string;
      venueName?: string;
      venueAddress?: string;
      startsAt?: string;
      endsAt?: string;
      status?: string;
      currentPhase?: string;
      expectedAttendees?: number;
    }
  ) {
    if (actor.orgRole !== 'OWNER' && actor.orgRole !== 'ADMIN') {
      throw new Error('FORBIDDEN');
    }

    const event = await prisma.event.findFirst({
      where: withOrgScope(actor.organizationId, { id: eventId, deletedAt: null }),
    });

    if (!event) throw new Error('NOT_FOUND');

    const nextStarts = data.startsAt ? new Date(data.startsAt) : event.startsAt;
    const nextEnds = data.endsAt ? new Date(data.endsAt) : event.endsAt;
    if (nextEnds <= nextStarts) {
      throw new Error('Tanggal selesai harus setelah tanggal mulai');
    }

    const updated = await prisma.event.update({
      where: { id: event.id },
      data: {
        name: data.name ?? event.name,
        description: data.description !== undefined ? data.description : event.description,
        venueName: data.venueName !== undefined ? data.venueName : event.venueName,
        venueAddress: data.venueAddress !== undefined ? data.venueAddress : event.venueAddress,
        startsAt: data.startsAt ? new Date(data.startsAt) : event.startsAt,
        endsAt: data.endsAt ? new Date(data.endsAt) : event.endsAt,
        status: data.status ?? event.status,
        currentPhase: data.currentPhase ?? event.currentPhase,
        expectedAttendees: data.expectedAttendees !== undefined ? Number(data.expectedAttendees) : event.expectedAttendees,
      },
      include: {
        organization: true,
        divisions: true,
        volunteers: true,
        committeeMembers: true,
        shifts: true,
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: event.id,
      actorId: actor.userId,
      action: 'event.updated',
      entityType: 'Event',
      entityId: event.id,
      before: { name: event.name, status: event.status, currentPhase: event.currentPhase },
      after: { name: updated.name, status: updated.status, currentPhase: updated.currentPhase },
    });

    return updated;
  }
}
