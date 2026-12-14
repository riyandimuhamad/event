import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { assertCan, assertDivision, assertEventInOrg, parseDate } from './event-scope';

export const RUNDOWN_STATUSES = ['PLANNED', 'RUNNING', 'DONE', 'SKIPPED'] as const;
export type RundownStatus = (typeof RUNDOWN_STATUSES)[number];

export interface RundownInput {
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string | null;
  divisionId?: string | null;
  notes?: string | null;
}

const include = { division: { select: { id: true, name: true, code: true } } } as const;

function times(input: { startsAt?: string; endsAt?: string }) {
  const startsAt = parseDate(input.startsAt, 'Waktu mulai');
  const endsAt = parseDate(input.endsAt, 'Waktu selesai');
  if (startsAt && endsAt && endsAt <= startsAt) throw new Error('Waktu selesai harus setelah waktu mulai');
  return { startsAt: startsAt ?? undefined, endsAt: endsAt ?? undefined };
}

export class RundownService {
  static async list(actor: Actor, eventId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'read', 'rundown', eventId);
    return prisma.rundownItem.findMany({ where: { eventId }, include, orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }] });
  }

  static async create(actor: Actor, eventId: string, input: RundownInput) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'rundown', eventId);
    await assertDivision(eventId, input.divisionId);
    const t = times(input);
    if (!t.startsAt || !t.endsAt) throw new Error('Waktu mulai dan selesai wajib diisi');
    const item = await prisma.rundownItem.create({
      data: {
        eventId,
        title: input.title.trim(),
        startsAt: t.startsAt,
        endsAt: t.endsAt,
        location: input.location?.trim() || null,
        divisionId: input.divisionId || null,
        notes: input.notes?.trim() || null,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'rundown.created',
      entityType: 'RundownItem',
      entityId: item.id,
      after: { title: item.title, startsAt: item.startsAt, endsAt: item.endsAt },
    });
    return item;
  }

  static async update(actor: Actor, eventId: string, itemId: string, input: Partial<RundownInput> & { status?: RundownStatus }) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'rundown', eventId);
    const item = await prisma.rundownItem.findFirst({ where: { id: itemId, eventId } });
    if (!item) throw new Error('NOT_FOUND');
    if (input.divisionId) await assertDivision(eventId, input.divisionId);
    const t = times({ startsAt: input.startsAt ?? item.startsAt.toISOString(), endsAt: input.endsAt ?? item.endsAt.toISOString() });
    const updated = await prisma.rundownItem.update({
      where: { id: itemId },
      data: {
        title: input.title?.trim(),
        startsAt: t.startsAt,
        endsAt: t.endsAt,
        location: input.location === undefined ? undefined : input.location?.trim() || null,
        divisionId: input.divisionId === undefined ? undefined : input.divisionId || null,
        notes: input.notes === undefined ? undefined : input.notes?.trim() || null,
        status: input.status,
      },
      include,
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: input.status && input.status !== item.status ? 'rundown.status_changed' : 'rundown.updated',
      entityType: 'RundownItem',
      entityId: item.id,
      before: { title: item.title, status: item.status },
      after: { title: updated.title, status: updated.status },
    });
    return updated;
  }

  static async remove(actor: Actor, eventId: string, itemId: string) {
    await assertEventInOrg(actor, eventId);
    assertCan(actor, 'write', 'rundown', eventId);
    const item = await prisma.rundownItem.findFirst({ where: { id: itemId, eventId } });
    if (!item) throw new Error('NOT_FOUND');
    await prisma.rundownItem.delete({ where: { id: itemId } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'rundown.deleted',
      entityType: 'RundownItem',
      entityId: item.id,
      before: { title: item.title },
    });
    return { id: itemId };
  }
}
