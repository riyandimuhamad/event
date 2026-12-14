import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { NotificationService } from './notification.service';
import { assertCan, assertEventInOrg } from './event-scope';

export const INCIDENT_CATEGORIES = ['MEDICAL', 'SECURITY', 'TECHNICAL', 'CROWD', 'LOST_FOUND', 'OTHER'] as const;
export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;

export interface IncidentInput {
  title: string;
  description?: string | null;
  category: (typeof INCIDENT_CATEGORIES)[number];
  severity: (typeof INCIDENT_SEVERITIES)[number];
  location?: string | null;
}

async function withPeople<T extends { reportedBy: string; resolvedBy: string | null }>(rows: T[]) {
  const ids = Array.from(new Set(rows.flatMap((r) => [r.reportedBy, r.resolvedBy]).filter((x): x is string => !!x)));
  const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } }) : [];
  const name = new Map(users.map((u) => [u.id, u.fullName]));
  return rows.map((r) => ({ ...r, reporterName: name.get(r.reportedBy) || '—', resolverName: r.resolvedBy ? name.get(r.resolvedBy) || '—' : null }));
}

/** People who run the event: org owners/admins plus every division head. */
async function managerIds(organizationId: string, eventId: string) {
  const [org, heads] = await Promise.all([
    prisma.organizationMember.findMany({ where: { organizationId, role: { in: ['OWNER', 'ADMIN'] } }, select: { userId: true } }),
    prisma.division.findMany({ where: { eventId, deletedAt: null, headUserId: { not: null } }, select: { headUserId: true } }),
  ]);
  return [...org.map((m) => m.userId), ...heads.map((d) => d.headUserId)];
}

export class IncidentService {
  static async list(actor: Actor, eventId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'incident', eventId);
    const rows = await prisma.incident.findMany({ where: { eventId }, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }] });
    return withPeople(rows);
  }

  static async create(actor: Actor, eventId: string, input: IncidentInput) {
    const event = await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'incident', eventId);
    const incident = await prisma.incident.create({
      data: {
        eventId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        category: input.category,
        severity: input.severity,
        location: input.location?.trim() || null,
        reportedBy: actor.userId,
      },
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'incident.reported',
      entityType: 'Incident',
      entityId: incident.id,
      after: { title: incident.title, category: incident.category, severity: incident.severity },
    });
    if (incident.severity === 'HIGH') {
      await NotificationService.notify(
        await managerIds(actor.organizationId, eventId),
        {
          type: 'incident.high',
          title: 'Insiden prioritas tinggi',
          body: `${incident.title}${incident.location ? ` · ${incident.location}` : ''} · ${event.name}`,
          link: await NotificationService.eventPath(actor.organizationId, eventId, 'incidents'),
        },
        actor.userId
      );
    }
    return (await withPeople([incident]))[0];
  }

  static async resolve(actor: Actor, eventId: string, incidentId: string, resolution: string, reopen = false) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'incident', eventId);
    const incident = await prisma.incident.findFirst({ where: { id: incidentId, eventId } });
    if (!incident) throw new Error('NOT_FOUND');
    const updated = await prisma.incident.update({
      where: { id: incidentId },
      data: reopen
        ? { status: 'OPEN', resolvedAt: null, resolvedBy: null }
        : { status: 'RESOLVED', resolution: resolution.trim() || null, resolvedAt: new Date(), resolvedBy: actor.userId },
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: reopen ? 'incident.reopened' : 'incident.resolved',
      entityType: 'Incident',
      entityId: incident.id,
      before: { status: incident.status },
      after: { status: updated.status, resolution: updated.resolution },
    });
    if (!reopen) {
      await NotificationService.notify(
        [incident.reportedBy],
        {
          type: 'incident.resolved',
          title: 'Insiden ditangani',
          body: incident.title,
          link: await NotificationService.eventPath(actor.organizationId, eventId, 'incidents'),
        },
        actor.userId
      );
    }
    return (await withPeople([updated]))[0];
  }
}
