import { Prisma } from '@prisma/client';
import { prisma, withOrgScope } from '@eventops/db';
import { MembershipService } from './membership.service';
import { Actor, RbacGuard, VolunteerRegistrationStatus } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { formatTime, jakartaDay } from '@/lib/format';

type Tx = Prisma.TransactionClient;

/**
 * Reserves the next VOL-XXXX numbers for an event. Serialised with an advisory lock so concurrent
 * registrations never collide, and based on the highest existing number so deletions never cause reuse.
 */
async function reserveVolunteerCodes(tx: Tx, eventId: string, count: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'volunteer-code:' + eventId}))`;
  const rows = await tx.$queryRaw<Array<{ max: number | null }>>`
    SELECT MAX(CAST(SUBSTRING(code FROM 5) AS INTEGER)) AS max
    FROM volunteers WHERE event_id = ${eventId}::uuid AND code ~ '^VOL-[0-9]+$'`;
  const start = Number(rows[0]?.max ?? 0) + 1;
  return Array.from({ length: count }, (_, i) => `VOL-${String(start + i).padStart(4, '0')}`);
}

async function assertDivisionInEvent(tx: Tx | typeof prisma, eventId: string, divisionId?: string | null) {
  if (!divisionId) return;
  const division = await tx.division.findFirst({ where: { id: divisionId, eventId, deletedAt: null } });
  if (!division) throw new Error('Divisi tidak ditemukan di event ini');
}

export class VolunteerService {
  public static async getVolunteers(
    actor: Actor,
    eventId: string,
    filters?: { divisionId?: string; status?: VolunteerRegistrationStatus; search?: string }
  ) {
    const event = await prisma.event.findFirst({
      where: { id: eventId, organizationId: actor.organizationId },
    });
    if (!event) {
      throw new Error('FORBIDDEN');
    }

    if (!RbacGuard.can(actor, 'read', 'volunteer', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const where: Record<string, unknown> = withOrgScope(actor.organizationId, {
      eventId,
      deletedAt: null,
    });

    if (filters?.divisionId) {
      where.divisionId = filters.divisionId;
    }
    if (filters?.status) {
      where.registrationStatus = filters.status;
    }
    if (filters?.search) {
      where.OR = [
        { fullName: { contains: filters.search, mode: 'insensitive' } },
        { code: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return prisma.volunteer.findMany({
      where,
      include: {
        division: true,
        shifts: {
          include: { shift: true },
        },
      },
      orderBy: { code: 'asc' },
    });
  }

  public static async updateRegistrationStatus(
    actor: Actor,
    volunteerId: string,
    status: VolunteerRegistrationStatus,
    notes?: string
  ) {
    const vol = await prisma.volunteer.findFirst({
      where: withOrgScope(actor.organizationId, { id: volunteerId, deletedAt: null }),
    });

    if (!vol) {
      throw new Error('NOT_FOUND');
    }

    // Volunteer boleh di-approve oleh Head divisi yang bersangkutan atau Event Manager/Owner
    const isHead = actor.eventRole === 'DIVISION_HEAD' && actor.divisionId === vol.divisionId;
    const isManagerOrOwner = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';

    if (!isHead && !isManagerOrOwner) {
      throw new Error('FORBIDDEN');
    }

    const updated = await prisma.volunteer.update({
      where: { id: vol.id },
      data: {
        registrationStatus: status,
        reviewedBy: actor.userId,
        reviewedAt: new Date(),
        notes: notes || vol.notes,
      },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: vol.eventId,
      actorId: actor.userId,
      action: `volunteer.status_${status.toLowerCase()}`,
      entityType: 'Volunteer',
      entityId: vol.id,
      before: { status: vol.registrationStatus },
      after: { status, notes },
    });

    return updated;
  }

  public static async checkInVolunteer(
    actor: Actor,
    volunteerCode: string,
    shiftId?: string,
    clientOpId?: string
  ) {
    if (!RbacGuard.can(actor, 'write', 'checkin', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    const vol = await prisma.volunteer.findFirst({
      where: withOrgScope(actor.organizationId, {
        code: volunteerCode.trim().toUpperCase(),
        deletedAt: null,
        ...(actor.eventId ? { eventId: actor.eventId } : {}),
      }),
      include: {
        division: { select: { name: true } },
        shifts: { include: { shift: true }, orderBy: { shift: { startsAt: 'asc' } } },
      },
    });

    if (!vol) {
      throw new Error('NOT_FOUND');
    }

    // Rule B3: Volunteer yang REJECTED atau WITHDRAWN tidak boleh di-check-in
    if (vol.registrationStatus === 'REJECTED' || vol.registrationStatus === 'WITHDRAWN') {
      const err = new Error('Volunteer berstatus DITOLAK atau MENGUNDURKAN DIRI tidak dapat melakukan check-in.');
      (err as unknown as { code: string }).code = 'VOLUNTEER_STATUS_INVALID';
      throw err;
    }
    if (vol.registrationStatus === 'PENDING') {
      const err = new Error('Pendaftaran volunteer ini belum diterima, jadi belum bisa check-in.');
      (err as unknown as { code: string }).code = 'VOLUNTEER_STATUS_INVALID';
      throw err;
    }

    const summary = {
      id: vol.id,
      code: vol.code,
      fullName: vol.fullName,
      divisionName: vol.division?.name || null,
    };

    // Rule B7: second check-in on the same day only warns and creates nothing.
    const today = jakartaDay();
    const existing = vol.shifts.find((s) => s.checkedInAt && jakartaDay(s.checkedInAt) === today);
    if (existing && existing.checkedInAt) {
      return {
        alreadyCheckedIn: true,
        checkedInAt: existing.checkedInAt,
        volunteer: summary,
        shiftName: existing.shift.name,
        message: `Volunteer sudah check-in pada pukul ${formatTime(existing.checkedInAt)}.`,
      };
    }

    const now = new Date();
    let override = false;

    // Rule B7: check in against an assigned shift — today's first, otherwise the next unchecked one.
    let target = shiftId
      ? vol.shifts.find((s) => s.shiftId === shiftId)
      : vol.shifts.find((s) => !s.checkedInAt && jakartaDay(s.shift.startsAt) === today) ||
        vol.shifts.find((s) => !s.checkedInAt);

    if (shiftId && !target) {
      const err = new Error('Volunteer tidak ditugaskan di shift ini.');
      (err as unknown as { code: string }).code = 'SHIFT_NOT_ASSIGNED';
      throw err;
    }
    if (target?.checkedInAt) {
      const err = new Error(`Shift ${target.shift.name} sudah tercatat check-in.`);
      (err as unknown as { code: string }).code = 'ALREADY_CHECKED_IN';
      throw err;
    }

    let shiftName: string;
    if (target) {
      await prisma.volunteerShift.update({
        where: { id: target.id },
        data: { checkedInAt: now, checkedInBy: actor.userId, status: 'CONFIRMED' },
      });
      shiftName = target.shift.name;
    } else {
      // No assigned shift left: record a cross-shift override on a division shift (Rule B7).
      const assignedIds = vol.shifts.map((s) => s.shiftId);
      const fallback = await prisma.shift.findFirst({
        where: {
          eventId: vol.eventId,
          id: { notIn: assignedIds },
          ...(vol.divisionId ? { divisionId: vol.divisionId } : {}),
        },
        orderBy: { startsAt: 'asc' },
      });
      if (!fallback) {
        const err = new Error('Volunteer belum ditugaskan ke shift mana pun.');
        (err as unknown as { code: string }).code = 'SHIFT_NOT_ASSIGNED';
        throw err;
      }
      await prisma.volunteerShift.create({
        data: { volunteerId: vol.id, shiftId: fallback.id, checkedInAt: now, checkedInBy: actor.userId, status: 'CONFIRMED' },
      });
      shiftName = fallback.name;
      override = true;
    }

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: vol.eventId,
      actorId: actor.userId,
      action: 'volunteer.checked_in',
      entityType: 'Volunteer',
      entityId: vol.id,
      after: { code: vol.code, fullName: vol.fullName, shift: shiftName, override, checkedInAt: now, clientOpId },
    });

    return {
      alreadyCheckedIn: false,
      checkedInAt: now,
      volunteer: summary,
      shiftName,
      message: override ? 'Check-in berhasil (di luar shift yang ditugaskan).' : 'Check-in berhasil.',
    };
  }

  /** Marks today's open check-in of a volunteer as finished (end of shift). */
  public static async checkOutVolunteer(actor: Actor, eventId: string, volunteerCode: string) {
    if (!RbacGuard.can(actor, 'write', 'checkin', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
    const vol = await prisma.volunteer.findFirst({
      where: withOrgScope(actor.organizationId, { code: volunteerCode.trim().toUpperCase(), eventId, deletedAt: null }),
      include: { division: { select: { name: true } }, shifts: { include: { shift: true }, orderBy: { checkedInAt: 'desc' } } },
    });
    if (!vol) throw new Error('NOT_FOUND');
    const open = vol.shifts.find((s) => s.checkedInAt && !s.checkedOutAt);
    if (!open) throw new Error('Volunteer belum check-in atau sudah check-out.');
    const now = new Date();
    await prisma.volunteerShift.update({ where: { id: open.id }, data: { checkedOutAt: now, status: 'COMPLETED' } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'volunteer.checked_out',
      entityType: 'Volunteer',
      entityId: vol.id,
      after: { code: vol.code, fullName: vol.fullName, shift: open.shift.name, checkedOutAt: now },
    });
    return {
      volunteer: { id: vol.id, code: vol.code, fullName: vol.fullName, divisionName: vol.division?.name || null },
      shiftName: open.shift.name,
      checkedInAt: open.checkedInAt,
      checkedOutAt: now,
      message: `Check-out pukul ${formatTime(now)}.`,
    };
  }

  public static async createVolunteer(
    actor: Actor,
    eventId: string,
    data: {
      fullName: string;
      email?: string;
      phone?: string;
      shirtSize?: string;
      divisionId?: string;
      registrationStatus?: VolunteerRegistrationStatus;
      shiftId?: string;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const created = await prisma.$transaction(async (tx) => {
      await assertDivisionInEvent(tx, eventId, data.divisionId);
      if (data.shiftId) {
        const shift = await tx.shift.findFirst({ where: { id: data.shiftId, eventId } });
        if (!shift) throw new Error('Shift tidak ditemukan di event ini');
      }
      const [code] = await reserveVolunteerCodes(tx, eventId, 1);
      const userId = await MembershipService.linkAccountByEmail(tx, actor.organizationId, data.email);
      const volunteer = await tx.volunteer.create({
        data: {
          organizationId: actor.organizationId,
          eventId,
          code,
          userId,
          fullName: data.fullName.trim(),
          email: data.email?.trim().toLowerCase() || null,
          phone: data.phone || null,
          shirtSize: data.shirtSize || null,
          divisionId: data.divisionId || null,
          registrationStatus: data.registrationStatus || 'APPROVED',
        },
        include: { division: true, shifts: { include: { shift: true } } },
      });
      if (data.shiftId) {
        await tx.volunteerShift.create({ data: { volunteerId: volunteer.id, shiftId: data.shiftId } });
      }
      return volunteer;
    });
    const code = created.code;

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'volunteer.created',
      entityType: 'Volunteer',
      entityId: created.id,
      after: { code, fullName: created.fullName, divisionId: data.divisionId },
    });

    return created;
  }

  public static async getShifts(actor: Actor, eventId: string) {
    if (!RbacGuard.can(actor, 'read', 'volunteer', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
    return prisma.shift.findMany({
      where: { eventId },
      include: { division: true, _count: { select: { volunteerShifts: true } } },
      orderBy: { startsAt: 'asc' },
    });
  }

  public static async createShift(
    actor: Actor,
    eventId: string,
    data: {
      name: string;
      divisionId?: string;
      startsAt: string;
      endsAt: string;
      capacity?: number;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const startsAt = new Date(data.startsAt);
    const endsAt = new Date(data.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new Error('Waktu selesai shift harus setelah waktu mulai');
    }

    let targetDivisionId = data.divisionId;
    if (!targetDivisionId) {
      const firstDiv = await prisma.division.findFirst({
        where: { eventId, deletedAt: null },
      });
      if (!firstDiv) throw new Error('Mohon buat divisi terlebih dahulu sebelum menambah shift');
      targetDivisionId = firstDiv.id;
    }

    return prisma.shift.create({
      data: {
        eventId,
        divisionId: targetDivisionId,
        name: data.name,
        startsAt,
        endsAt,
        capacity: data.capacity ? Number(data.capacity) : null,
      },
      include: {
        division: true,
      },
    });
  }

  public static async deleteShift(actor: Actor, shiftId: string) {
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      include: { event: true },
    });

    if (!shift || shift.event.organizationId !== actor.organizationId) {
      throw new Error('NOT_FOUND');
    }

    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId, eventId: shift.eventId })) {
      throw new Error('FORBIDDEN');
    }

    return prisma.shift.delete({
      where: { id: shiftId },
    });
  }

  public static async updateVolunteer(
    actor: Actor,
    volunteerId: string,
    data: {
      fullName?: string;
      email?: string;
      phone?: string;
      shirtSize?: string;
      divisionId?: string | null;
      registrationStatus?: VolunteerRegistrationStatus;
      shiftId?: string | null;
    }
  ) {
    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    const vol = await prisma.volunteer.findFirst({
      where: withOrgScope(actor.organizationId, { id: volunteerId, deletedAt: null }),
    });

    if (!vol) throw new Error('NOT_FOUND');

    await assertDivisionInEvent(prisma, vol.eventId, data.divisionId);

    // Rule B5: shirt size is fixed once a shirt has been handed out.
    if (data.shirtSize !== undefined && data.shirtSize !== vol.shirtSize) {
      const shirtTaken = await prisma.inventoryDistribution.findFirst({
        where: { recipientType: 'VOLUNTEER', recipientId: vol.id, status: 'TAKEN', inventoryItem: { category: 'SHIRT' } },
      });
      if (shirtTaken) throw new Error('Ukuran kaos tidak bisa diubah karena kaos sudah diambil');
    }

    const email = data.email !== undefined ? data.email?.trim().toLowerCase() || null : vol.email;
    const userId = vol.userId ?? (await MembershipService.linkAccountByEmail(prisma, actor.organizationId, email));

    const updated = await prisma.volunteer.update({
      where: { id: vol.id },
      data: {
        fullName: data.fullName?.trim() || vol.fullName,
        email,
        userId,
        phone: data.phone !== undefined ? data.phone || null : vol.phone,
        shirtSize: data.shirtSize !== undefined ? data.shirtSize || null : vol.shirtSize,
        divisionId: data.divisionId !== undefined ? data.divisionId : vol.divisionId,
        registrationStatus: data.registrationStatus ?? vol.registrationStatus,
      },
      include: {
        division: true,
        shifts: { include: { shift: true } },
      },
    });

    if (data.shiftId !== undefined) {
      // Attendance history is never rewritten: only unattended assignments are moved or removed.
      const pending = await prisma.volunteerShift.findFirst({ where: { volunteerId: vol.id, checkedInAt: null } });
      if (!data.shiftId) {
        if (pending) await prisma.volunteerShift.delete({ where: { id: pending.id } });
      } else {
        const shift = await prisma.shift.findFirst({ where: { id: data.shiftId, eventId: vol.eventId } });
        if (!shift) throw new Error('Shift tidak ditemukan di event ini');
        const already = await prisma.volunteerShift.findFirst({ where: { volunteerId: vol.id, shiftId: data.shiftId } });
        if (!already) {
          if (pending) {
            await prisma.volunteerShift.update({ where: { id: pending.id }, data: { shiftId: data.shiftId } });
          } else {
            await prisma.volunteerShift.create({ data: { volunteerId: vol.id, shiftId: data.shiftId } });
          }
        }
      }
    }

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: vol.eventId,
      actorId: actor.userId,
      action: 'volunteer.updated',
      entityType: 'Volunteer',
      entityId: vol.id,
      before: { fullName: vol.fullName, shirtSize: vol.shirtSize, divisionId: vol.divisionId, status: vol.registrationStatus },
      after: { fullName: updated.fullName, shirtSize: updated.shirtSize, divisionId: updated.divisionId, status: updated.registrationStatus },
    });

    return prisma.volunteer.findUniqueOrThrow({
      where: { id: vol.id },
      include: { division: true, shifts: { include: { shift: true } } },
    });
  }

  public static async deleteVolunteer(actor: Actor, volunteerId: string) {
    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    const vol = await prisma.volunteer.findFirst({
      where: withOrgScope(actor.organizationId, { id: volunteerId, deletedAt: null }),
    });

    if (!vol) throw new Error('NOT_FOUND');

    const updated = await prisma.volunteer.update({
      where: { id: vol.id },
      data: { deletedAt: new Date() },
    });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId: vol.eventId,
      actorId: actor.userId,
      action: 'volunteer.deleted',
      entityType: 'Volunteer',
      entityId: vol.id,
      before: { code: vol.code, fullName: vol.fullName },
    });

    return updated;
  }

  public static async bulkImportVolunteers(
    actor: Actor,
    eventId: string,
    items: Array<{
      fullName: string;
      email?: string;
      phone?: string;
      shirtSize?: string;
      divisionId?: string;
      registrationStatus?: VolunteerRegistrationStatus;
      notes?: string;
    }>
  ) {
    if (!RbacGuard.can(actor, 'write', 'volunteer', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    if (!items || items.length === 0) {
      throw new Error('Data volunteer untuk diimpor tidak boleh kosong');
    }

    const createdList = await prisma.$transaction(async (tx) => {
      for (const item of items) await assertDivisionInEvent(tx, eventId, item.divisionId);
      const codes = await reserveVolunteerCodes(tx, eventId, items.length);
      const list = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const userId = await MembershipService.linkAccountByEmail(tx, actor.organizationId, item.email);
        list.push(
          await tx.volunteer.create({
            data: {
              organizationId: actor.organizationId,
              eventId,
              code: codes[i],
              userId,
              fullName: item.fullName.trim(),
              email: item.email?.trim().toLowerCase() || null,
              phone: item.phone || null,
              shirtSize: item.shirtSize || null,
              divisionId: item.divisionId || null,
              registrationStatus: item.registrationStatus || 'PENDING',
              notes: item.notes || null,
            },
            include: { division: true },
          })
        );
      }
      return list;
    }, { timeout: 60_000 });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'volunteer.bulk_imported',
      entityType: 'Volunteer',
      entityId: eventId,
      after: { count: createdList.length },
    });

    return createdList;
  }
}

