import { prisma } from '@eventops/db';
import { Actor } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { NotificationService } from './notification.service';
import { assertCan, assertEventInOrg } from './event-scope';

const SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  shirtSize?: string | null;
  divisionId?: string | null;
  motivation?: string | null;
}

export class RegistrationService {
  /** Public info for the sign-up page. Only open, non-deleted events are visible. */
  static async publicEvent(eventId: string) {
    if (!UUID.test(eventId)) return null;
    const event = await prisma.event.findFirst({
      where: { id: eventId, deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        venueName: true,
        startsAt: true,
        endsAt: true,
        registrationOpen: true,
        registrationNote: true,
        organization: { select: { name: true } },
        divisions: { where: { deletedAt: null }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    return event;
  }

  static async register(eventId: string, input: PublicRegistrationInput) {
    const event = await RegistrationService.publicEvent(eventId);
    if (!event) throw new Error('NOT_FOUND');
    if (!event.registrationOpen) throw new Error('Pendaftaran volunteer untuk event ini sudah ditutup');

    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    if (input.shirtSize && !SHIRT_SIZES.includes(input.shirtSize)) throw new Error('Ukuran kaos tidak valid');
    if (input.divisionId && !event.divisions.some((d) => d.id === input.divisionId)) throw new Error('Divisi tidak ditemukan');

    const full = await prisma.event.findUniqueOrThrow({ where: { id: eventId }, select: { organizationId: true } });
    const duplicate = await prisma.volunteer.findFirst({ where: { eventId, email, deletedAt: null }, select: { id: true } });
    if (duplicate) throw new Error('Email ini sudah terdaftar sebagai volunteer di event ini');

    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'volunteer-code:' + eventId}))`;
      const rows = await tx.$queryRaw<Array<{ max: number | null }>>`
        SELECT MAX(CAST(SUBSTRING(code FROM 5) AS INTEGER)) AS max
        FROM volunteers WHERE event_id = ${eventId}::uuid AND code ~ '^VOL-[0-9]+$'`;
      const code = `VOL-${String(Number(rows[0]?.max ?? 0) + 1).padStart(4, '0')}`;
      return tx.volunteer.create({
        data: {
          organizationId: full.organizationId,
          eventId,
          code,
          fullName,
          email,
          phone: input.phone.trim(),
          shirtSize: input.shirtSize || null,
          divisionId: input.divisionId || null,
          registrationStatus: 'PENDING',
          notes: input.motivation?.trim() ? `Motivasi: ${input.motivation.trim()}` : null,
        },
      });
    });

    await AuditLogger.log({
      organizationId: full.organizationId,
      eventId,
      action: 'volunteer.self_registered',
      entityType: 'Volunteer',
      entityId: created.id,
      after: { code: created.code, fullName },
    });

    const managers = await prisma.organizationMember.findMany({
      where: { organizationId: full.organizationId, role: { in: ['OWNER', 'ADMIN'] } },
      select: { userId: true },
    });
    const heads = input.divisionId ? await NotificationService.divisionHeads([input.divisionId]) : [];
    await NotificationService.notify([...managers.map((m) => m.userId), ...heads], {
      type: 'volunteer.registered',
      title: 'Pendaftar volunteer baru',
      body: `${fullName} mendaftar di ${event.name}. Tinjau dan setujui di halaman Volunteer.`,
      link: await NotificationService.eventPath(full.organizationId, eventId, 'volunteers?status=PENDING'),
    });

    return { code: created.code, eventName: event.name };
  }

  static async setOpen(actor: Actor, eventId: string, open: boolean, note?: string | null) {
    await assertEventInOrg(actor, eventId);
    const isManager = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';
    if (!isManager) throw new Error('FORBIDDEN');
    assertCan(actor, 'write', 'volunteer', eventId);
    const updated = await prisma.event.update({
      where: { id: eventId },
      data: { registrationOpen: open, registrationNote: note === undefined ? undefined : note?.trim() || null },
      select: { registrationOpen: true, registrationNote: true },
    });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: open ? 'event.registration_opened' : 'event.registration_closed',
      entityType: 'Event',
      entityId: eventId,
      after: updated,
    });
    return updated;
  }
}
