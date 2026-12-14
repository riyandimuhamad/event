import { prisma } from '@eventops/db';
import { Actor, RbacAction, RbacGuard, RbacResource } from '@eventops/shared';

/** Throws NOT_FOUND unless the event exists, is not deleted and belongs to the actor's organization. */
export async function assertEventInOrg(actor: Actor, eventId: string) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizationId: actor.organizationId, deletedAt: null },
    select: { id: true, name: true, organizationId: true },
  });
  if (!event) throw new Error('NOT_FOUND');
  return event;
}

export function assertCan(actor: Actor, action: RbacAction, resource: RbacResource, eventId: string, divisionId?: string | null) {
  if (!RbacGuard.can(actor, action, resource, { organizationId: actor.organizationId, eventId, divisionId: divisionId || undefined })) {
    throw new Error('FORBIDDEN');
  }
}

export async function assertDivision(eventId: string, divisionId?: string | null) {
  if (!divisionId) return null;
  const division = await prisma.division.findFirst({ where: { id: divisionId, eventId, deletedAt: null }, select: { id: true, name: true } });
  if (!division) throw new Error('Divisi tidak ditemukan di event ini');
  return division;
}

export function parseDate(value: string | null | undefined, label: string) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`${label} tidak valid`);
  return d;
}
