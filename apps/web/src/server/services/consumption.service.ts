import { prisma, withOrgScope } from '@eventops/db';
import { Actor, RbacGuard, RecipientType } from '@eventops/shared';
import { AuditLogger } from '@/lib/audit/audit-logger';
import { jakartaDay } from '@/lib/format';

export interface DistributeMealInput {
  slotId: string;
  recipientType: RecipientType;
  recipientId: string;
  quantity?: number;
  clientOpId?: string;
}

export class ConsumptionService {
  public static async getSlots(actor: Actor, eventId: string) {
    const event = await prisma.event.findFirst({
      where: { id: eventId, organizationId: actor.organizationId },
    });
    if (!event) {
      throw new Error('FORBIDDEN');
    }

    if (!RbacGuard.can(actor, 'read', 'consumption', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    return prisma.consumptionSlot.findMany({
      where: { eventId },
      include: {
        _count: { select: { distributions: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
  }

  public static async getSlotRecipients(actor: Actor, eventId: string, slotId: string) {
    if (!RbacGuard.can(actor, 'read', 'consumption', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }

    const slot = await prisma.consumptionSlot.findFirst({
      where: { id: slotId, eventId, event: { organizationId: actor.organizationId } },
    });
    if (!slot) throw new Error('NOT_FOUND');

    const volunteers = await prisma.volunteer.findMany({
      where: withOrgScope(actor.organizationId, {
        eventId,
        deletedAt: null,
        registrationStatus: 'APPROVED',
      }),
      select: {
        id: true,
        code: true,
        fullName: true,
        division: { select: { name: true } },
        shifts: { select: { checkedInAt: true } },
      },
      orderBy: { fullName: 'asc' },
    });

    const distributions = await prisma.consumptionDistribution.findMany({
      where: { slotId },
      select: { recipientId: true },
    });
    const servedMap = new Set(distributions.map((d) => d.recipientId));
    const today = jakartaDay();

    return volunteers.map((v) => ({
      id: v.id,
      code: v.code,
      fullName: v.fullName,
      divisionName: v.division?.name || null,
      type: 'VOLUNTEER' as RecipientType,
      hasCheckedIn: v.shifts.some((s) => s.checkedInAt !== null && jakartaDay(s.checkedInAt) === today),
      isServed: servedMap.has(v.id),
    }));
  }

  /** Rule B6: anyone with consumption write access may close a slot; only managers may reopen it. */
  public static async setSlotStatus(actor: Actor, eventId: string, slotId: string, status: 'OPEN' | 'CLOSED') {
    if (!RbacGuard.can(actor, 'write', 'consumption', { organizationId: actor.organizationId, eventId })) {
      throw new Error('FORBIDDEN');
    }
    const isManager = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';
    if (status === 'OPEN' && !isManager) {
      throw new Error('Hanya Event Manager yang boleh membuka kembali slot konsumsi');
    }
    const slot = await prisma.consumptionSlot.findFirst({
      where: { id: slotId, eventId, event: { organizationId: actor.organizationId } },
    });
    if (!slot) throw new Error('NOT_FOUND');
    if (slot.status === status) return slot;

    const updated = await prisma.consumptionSlot.update({ where: { id: slot.id }, data: { status } });
    await AuditLogger.log({
      organizationId: actor.organizationId,
      eventId,
      actorId: actor.userId,
      action: status === 'CLOSED' ? 'consumption.slot_closed' : 'consumption.slot_reopened',
      entityType: 'ConsumptionSlot',
      entityId: slot.id,
      before: { status: slot.status },
      after: { label: slot.label, status },
    });
    return updated;
  }

  public static async distributeMeal(actor: Actor, input: DistributeMealInput) {
    if (!RbacGuard.can(actor, 'write', 'consumption', { organizationId: actor.organizationId })) {
      throw new Error('FORBIDDEN');
    }

    // Check idempotency with clientOpId
    if (input.clientOpId) {
      const existingOp = await prisma.consumptionDistribution.findUnique({
        where: { clientOpId: input.clientOpId },
      });
      if (existingOp) {
        const currentSlot = await prisma.consumptionSlot.findUnique({
          where: { id: input.slotId },
        });
        return {
          success: true,
          distribution: existingOp,
          idempotent: true,
          servedCount: currentSlot?.servedCount ?? 0,
        };
      }
    }

    return prisma.$transaction(async (tx) => {
      const slot = await tx.consumptionSlot.findFirst({
        where: { id: input.slotId, event: { organizationId: actor.organizationId } },
      });

      if (!slot) {
        throw new Error('Slot konsumsi tidak ditemukan.');
      }

      // Rule B6: Slot yang CLOSED MUST NOT menerima distribusi baru.
      if (slot.status === 'CLOSED') {
        const err = new Error('Slot konsumsi sudah ditutup.');
        (err as unknown as { code: string }).code = 'SLOT_CLOSED';
        throw err;
      }

      // Rule B6: Satu penerima hanya boleh menerima satu kali per slot
      const alreadyDistributed = await tx.consumptionDistribution.findUnique({
        where: {
          slotId_recipientType_recipientId: {
            slotId: input.slotId,
            recipientType: input.recipientType,
            recipientId: input.recipientId,
          },
        },
      });

      if (alreadyDistributed) {
        const err = new Error('Penerima sudah mendapatkan makanan pada slot konsumsi ini.');
        (err as unknown as { code: string }).code = 'ALREADY_SERVED';
        throw err;
      }

      // Rule B6: Pemberian makan hanya boleh untuk relawan yang sudah check-in
      if (input.recipientType === 'VOLUNTEER') {
        const vol = await tx.volunteer.findFirst({
          where: { id: input.recipientId, eventId: slot.eventId, deletedAt: null },
          include: { shifts: true },
        });

        if (!vol) throw new Error('Volunteer tidak terdaftar di event ini.');

        const today = jakartaDay();
        const hasCheckedIn = vol.shifts.some((s) => s.checkedInAt !== null && jakartaDay(s.checkedInAt) === today);
        if (!hasCheckedIn) {
          const err = new Error('Relawan belum melakukan check-in hari ini.');
          (err as unknown as { code: string }).code = 'NOT_CHECKED_IN';
          throw err;
        }
      }

      const qty = input.quantity || 1;

      // Insert distribution
      const distribution = await tx.consumptionDistribution.create({
        data: {
          slotId: input.slotId,
          recipientType: input.recipientType,
          recipientId: input.recipientId,
          quantity: qty,
          distributedBy: actor.userId,
          clientOpId: input.clientOpId,
        },
      });

      // Update slot served_count in the same transaction
      const updatedSlot = await tx.consumptionSlot.update({
        where: { id: input.slotId },
        data: {
          servedCount: { increment: qty },
        },
      });

      await AuditLogger.log(
        {
          organizationId: actor.organizationId,
          eventId: slot.eventId,
          actorId: actor.userId,
          action: 'consumption.distributed',
          entityType: 'ConsumptionDistribution',
          entityId: distribution.id,
          after: {
            slotId: slot.id,
            recipientType: input.recipientType,
            recipientId: input.recipientId,
            quantity: qty,
          },
        },
        tx
      );

      return {
        success: true,
        distribution,
        servedCount: updatedSlot.servedCount,
        idempotent: false,
      };
    });
  }
}
