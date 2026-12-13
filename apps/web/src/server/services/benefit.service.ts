import { prisma } from '@eventops/db';
import { Actor, RbacGuard, BenefitCertificateStatus } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';

const ATTENDED_SHIFT_STATUSES = ['CONFIRMED', 'COMPLETED'];

function isManager(actor: Actor) {
  return actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';
}

/**
 * Event code for certificate numbers: initials of slug words, with numbers and short words kept whole
 * (festival-musik-nusantara-2026 → FMN2026, fmn-2026 → FMN2026).
 */
export function eventCertificateCode(slug: string) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) || w.length <= 4 ? w : w[0]))
    .join('')
    .toUpperCase()
    .slice(0, 12);
}

export class BenefitService {
  private static async assertEvent(actor: Actor, eventId: string) {
    const event = await prisma.event.findFirst({
      where: { id: eventId, organizationId: actor.organizationId, deletedAt: null },
    });
    if (!event) throw new Error('FORBIDDEN');
    return event;
  }

  private static async loadBenefit(actor: Actor, benefitId: string) {
    const benefit = await prisma.benefit.findFirst({
      where: { id: benefitId, event: { organizationId: actor.organizationId } },
    });
    if (!benefit) throw new Error('NOT_FOUND');
    return benefit;
  }

  public static async getBenefits(actor: Actor, eventId: string) {
    await this.assertEvent(actor, eventId);
    if (!RbacGuard.can(actor, 'read', 'benefit', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const benefits = await prisma.benefit.findMany({
      where: { eventId },
      include: { events: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });

    const volunteerIds = benefits.filter((b) => b.recipientType === 'VOLUNTEER').map((b) => b.recipientId);
    const volunteers = await prisma.volunteer.findMany({
      where: { id: { in: volunteerIds } },
      select: {
        id: true,
        code: true,
        fullName: true,
        division: { select: { name: true } },
        shifts: { select: { status: true } },
      },
    });
    const volMap = new Map(volunteers.map((v) => [v.id, v]));

    return benefits
      .map((b) => {
        const vol = volMap.get(b.recipientId);
        return {
          ...b,
          recipientName: vol?.fullName || 'Penerima',
          recipientCode: vol?.code || '',
          recipientDivision: vol?.division?.name || null,
          attended: !!vol?.shifts.some((s) => ATTENDED_SHIFT_STATUSES.includes(s.status)),
          amountNumber: b.amount ? Number(b.amount) : 0,
        };
      })
      .sort((a, b) => a.recipientCode.localeCompare(b.recipientCode));
  }

  /** Volunteers that attended (checked in at least once) and do not have the given benefit yet. */
  public static async getEligibleVolunteerIds(eventId: string) {
    const vols = await prisma.volunteer.findMany({
      where: {
        eventId,
        deletedAt: null,
        registrationStatus: 'APPROVED',
        shifts: { some: { status: { in: ATTENDED_SHIFT_STATUSES } } },
      },
      select: { id: true },
    });
    return vols.map((v) => v.id);
  }

  /** Creates fee and certificate rows for every attending volunteer that does not have them yet. */
  public static async generateForAttendees(actor: Actor, eventId: string, feeAmount: number) {
    if (!isManager(actor)) throw new Error('FORBIDDEN');
    await this.assertEvent(actor, eventId);
    if (!Number.isInteger(feeAmount) || feeAmount < 0) throw new Error('Nominal fee tidak valid');

    const ids = await this.getEligibleVolunteerIds(eventId);
    if (ids.length === 0) {
      throw new Error('Belum ada volunteer yang tercatat hadir (check-in) di event ini');
    }

    const rows = ids.flatMap((recipientId) => [
      ...(feeAmount > 0
        ? [{ eventId, recipientType: 'VOLUNTEER', recipientId, kind: 'FEE', amount: BigInt(feeAmount), status: 'UNPAID' }]
        : []),
      { eventId, recipientType: 'VOLUNTEER', recipientId, kind: 'CERTIFICATE', status: 'NOT_PRINTED' },
    ]);
    const created = await prisma.benefit.createMany({ data: rows, skipDuplicates: true });

    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: 'benefit.generated',
      entityType: 'Event',
      entityId: eventId,
      after: { recipients: ids.length, created: created.count, feeAmount },
    });
    return { recipients: ids.length, created: created.count };
  }

  /** Rule B8: UNPAID → PROCESSING. */
  public static async markProcessing(actor: Actor, benefitIds: string[]) {
    if (!isManager(actor)) throw new Error('FORBIDDEN_DISBURSE');
    const benefits = await prisma.benefit.findMany({
      where: { id: { in: benefitIds }, kind: 'FEE', status: 'UNPAID', event: { organizationId: actor.organizationId } },
    });
    if (benefits.length === 0) throw new Error('Tidak ada fee berstatus Belum dibayar yang dipilih');

    await prisma.$transaction(async (tx) => {
      for (const b of benefits) {
        await tx.benefit.update({ where: { id: b.id }, data: { status: 'PROCESSING' } });
        await tx.benefitEvent.create({
          data: { benefitId: b.id, fromStatus: 'UNPAID', toStatus: 'PROCESSING', actorId: actor.userId, note: 'Fee masuk proses pencairan.' },
        });
        await AuditLogger.log(
          {
            organizationId: actor.organizationId,
            eventId: b.eventId,
            actorId: actor.userId,
            action: 'benefit.processing',
            entityType: 'Benefit',
            entityId: b.id,
            before: { status: 'UNPAID' },
            after: { status: 'PROCESSING' },
          },
          tx
        );
      }
    });
    return { count: benefits.length };
  }

  /** Rule B8: PROCESSING → PAID requires a proof of transfer and a payment date. */
  public static async disburseFee(actor: Actor, benefitId: string, proofFileId: string, paidAt?: Date) {
    if (!isManager(actor)) throw new Error('FORBIDDEN_DISBURSE');

    const benefit = await this.loadBenefit(actor, benefitId);
    if (benefit.kind !== 'FEE') throw new Error('NOT_FOUND');
    if (benefit.status === 'PAID') throw new Error('Fee ini sudah dibayar');
    if (benefit.status !== 'PROCESSING') {
      const err = new Error('Fee harus diproses dulu sebelum ditandai lunas.');
      (err as unknown as { code: string }).code = 'INVALID_TRANSITION';
      throw err;
    }
    if (!proofFileId) {
      const err = new Error('Pencairan fee wajib menyertakan file bukti transfer.');
      (err as unknown as { code: string }).code = 'PROOF_FILE_REQUIRED';
      throw err;
    }
    const proof = await prisma.file.findFirst({ where: { id: proofFileId, organizationId: actor.organizationId } });
    if (!proof) throw new Error('File bukti transfer tidak ditemukan');

    const paymentDate = paidAt || new Date();
    if (paymentDate.getTime() > Date.now() + 60_000) throw new Error('Tanggal bayar tidak boleh di masa depan');

    return prisma.$transaction(async (tx) => {
      const updated = await tx.benefit.update({
        where: { id: benefitId },
        data: { status: 'PAID', proofFileId, paidAt: paymentDate },
      });
      await tx.fileLink.create({ data: { fileId: proof.id, entityType: 'Benefit', entityId: benefit.id } });
      await tx.benefitEvent.create({
        data: {
          benefitId,
          fromStatus: benefit.status,
          toStatus: 'PAID',
          actorId: actor.userId,
          note: 'Pencairan fee diverifikasi dengan bukti transfer.',
        },
      });
      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId: benefit.eventId,
          actorId: actor.userId,
          action: 'benefit.disbursed',
          entityType: 'Benefit',
          entityId: benefit.id,
          before: { status: benefit.status },
          after: { status: 'PAID', proofFileId, paidAt: paymentDate },
        },
        tx
      );
      return updated;
    });
  }

  /**
   * Rule B8: a certificate number is issued once (CERT/{EVENT}/{YEAR}/{SEQ}) and only for recipients
   * who attended. PRINTED → DELIVERED afterwards.
   */
  public static async updateCertificateStatus(actor: Actor, benefitId: string, status: BenefitCertificateStatus) {
    if (!isManager(actor)) throw new Error('FORBIDDEN');

    const benefit = await this.loadBenefit(actor, benefitId);
    if (benefit.kind !== 'CERTIFICATE') throw new Error('NOT_FOUND');
    if (benefit.status === status) return benefit;

    if (status === 'PRINTED' || status === 'DELIVERED') {
      const attended = await prisma.volunteerShift.findFirst({
        where: { volunteerId: benefit.recipientId, status: { in: ATTENDED_SHIFT_STATUSES } },
      });
      if (benefit.recipientType === 'VOLUNTEER' && !attended) {
        throw new Error('Sertifikat hanya bisa dicetak untuk volunteer yang tercatat hadir');
      }
    }
    if (status === 'DELIVERED' && benefit.status === 'NOT_PRINTED') {
      throw new Error('Cetak sertifikat dulu sebelum ditandai diterima');
    }

    return prisma.$transaction(async (tx) => {
      let certificateNumber = benefit.certificateNumber;
      if (!certificateNumber && status !== 'NOT_PRINTED') {
        // Serialise number issuance per event so sequence numbers never collide.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${benefit.eventId}))`;
        const event = await tx.event.findUniqueOrThrow({ where: { id: benefit.eventId } });
        const issued = await tx.benefit.count({
          where: { eventId: benefit.eventId, kind: 'CERTIFICATE', certificateNumber: { not: null } },
        });
        const year = event.startsAt.getFullYear();
        certificateNumber = `CERT/${eventCertificateCode(event.slug)}/${year}/${String(issued + 1).padStart(4, '0')}`;
      }

      const updated = await tx.benefit.update({
        where: { id: benefitId },
        data: { status, certificateNumber },
      });
      await tx.benefitEvent.create({
        data: {
          benefitId,
          fromStatus: benefit.status,
          toStatus: status,
          actorId: actor.userId,
          note: status === 'PRINTED' ? `Sertifikat ${certificateNumber} dicetak` : 'Sertifikat diterima penerima',
        },
      });
      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId: benefit.eventId,
          actorId: actor.userId,
          action: `benefit.certificate_${status.toLowerCase()}`,
          entityType: 'Benefit',
          entityId: benefit.id,
          before: { status: benefit.status },
          after: { status, certificateNumber },
        },
        tx
      );
      return updated;
    });
  }
}
