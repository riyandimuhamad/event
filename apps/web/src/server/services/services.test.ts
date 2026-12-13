import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { prisma } from '@eventops/db';
import { RequisitionService } from './requisition.service';
import { VolunteerService } from './volunteer.service';
import { ConsumptionService } from './consumption.service';
import { BenefitService } from './benefit.service';
import { Actor } from '@eventops/shared';

/**
 * Integration tests against a real database. Every test run builds its own organization, event and
 * people (suffix-tagged so parallel runs never collide) and removes them afterwards, so the suite
 * does not depend on seed data and leaves the database as it found it.
 */
describe('EventOps Domain Services Integration Tests', () => {
  const tag = randomUUID().slice(0, 8);
  let orgId: string;
  let eventId: string;
  let divAcaraId: string;
  let divLogistikId: string;
  let divKonsumsiId: string;
  const userIds: string[] = [];

  let ownerActor: Actor;
  let headAcaraActor: Actor;
  let headLogistikActor: Actor;
  let headKonsumsiActor: Actor;
  let volunteerActor: Actor;

  const makeUser = async (name: string) => {
    const user = await prisma.user.create({ data: { email: `${name}.${tag}@test.local`, fullName: `Test ${name}` } });
    userIds.push(user.id);
    return user;
  };

  beforeAll(async () => {
    const now = new Date();
    const org = await prisma.organization.create({ data: { slug: `test-org-${tag}`, name: `Test Org ${tag}` } });
    orgId = org.id;

    const event = await prisma.event.create({
      data: {
        organizationId: orgId,
        name: 'Test Event',
        slug: `test-event-${tag}`,
        startsAt: new Date(now.getTime() - 60 * 60 * 1000),
        endsAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        status: 'ONGOING',
        currentPhase: 'DAY_OF',
      },
    });
    eventId = event.id;

    const makeDivision = (name: string, code: string) =>
      prisma.division.create({ data: { organizationId: orgId, eventId, name, code } });
    divAcaraId = (await makeDivision('Acara', 'ACR')).id;
    divLogistikId = (await makeDivision('Logistik', 'LOG')).id;
    divKonsumsiId = (await makeDivision('Konsumsi', 'KSM')).id;

    const [ownerUser, headAcaraUser, headLogistikUser, headKonsumsiUser, volunteerUser] = await Promise.all([
      makeUser('owner'),
      makeUser('head-acara'),
      makeUser('head-logistik'),
      makeUser('head-konsumsi'),
      makeUser('volunteer'),
    ]);
    await prisma.organizationMember.create({ data: { organizationId: orgId, userId: ownerUser.id, role: 'OWNER' } });

    // A shift running right now, so check-in (Rule B7) and meal distribution (Rule B6) apply today.
    const shift = await prisma.shift.create({
      data: {
        eventId,
        divisionId: divAcaraId,
        name: 'Shift Test',
        startsAt: new Date(now.getTime() - 60 * 1000),
        endsAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
      },
    });
    const makeVolunteer = (code: string, registrationStatus: string, userId?: string) =>
      prisma.volunteer.create({
        data: {
          organizationId: orgId,
          eventId,
          divisionId: divAcaraId,
          code,
          fullName: `Volunteer ${code}`,
          registrationStatus,
          userId,
          shifts: { create: { shiftId: shift.id } },
        },
      });
    const approved = await makeVolunteer('VOL-0001', 'APPROVED', volunteerUser.id);
    await makeVolunteer('VOL-0002', 'APPROVED');
    await makeVolunteer('VOL-0003', 'REJECTED');

    await prisma.consumptionSlot.create({
      data: {
        eventId,
        kind: 'BREAKFAST',
        label: 'Sarapan Pagi Hari 1',
        startsAt: new Date(now.getTime() - 60 * 1000),
        endsAt: new Date(now.getTime() + 3 * 60 * 60 * 1000),
        targetRecipients: 50,
        status: 'OPEN',
      },
    });

    const vendor = await prisma.vendor.create({
      data: { organizationId: orgId, name: 'Test Vendor', category: 'SOUND', contactName: 'Kontak Vendor' },
    });
    await prisma.vendorCrew.create({ data: { eventId, vendorId: vendor.id, fullName: 'Kru Test', role: 'Operator' } });

    await prisma.benefit.create({
      data: { eventId, recipientType: 'VOLUNTEER', recipientId: approved.id, kind: 'FEE', status: 'UNPAID', amount: BigInt(150000) },
    });

    ownerActor = { userId: ownerUser.id, organizationId: orgId, orgRole: 'OWNER', eventId, eventRole: 'OWNER' };
    headAcaraActor = {
      userId: headAcaraUser.id,
      organizationId: orgId,
      orgRole: 'MEMBER',
      eventId,
      eventRole: 'DIVISION_HEAD',
      divisionId: divAcaraId,
    };
    headLogistikActor = {
      userId: headLogistikUser.id,
      organizationId: orgId,
      orgRole: 'MEMBER',
      eventId,
      eventRole: 'DIVISION_HEAD',
      divisionId: divLogistikId,
    };
    headKonsumsiActor = {
      userId: headKonsumsiUser.id,
      organizationId: orgId,
      orgRole: 'MEMBER',
      eventId,
      eventRole: 'DIVISION_HEAD',
      divisionId: divKonsumsiId,
    };
    volunteerActor = {
      userId: volunteerUser.id,
      organizationId: orgId,
      orgRole: 'MEMBER',
      eventId,
      eventRole: 'VOLUNTEER',
      divisionId: divAcaraId,
    };
  });

  afterAll(async () => {
    if (!orgId) return;
    const event = { eventId };
    const benefits = await prisma.benefit.findMany({ where: event, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { organizationId: orgId } });
    await prisma.benefitEvent.deleteMany({ where: { benefitId: { in: benefits.map((b) => b.id) } } });
    await prisma.benefit.deleteMany({ where: event });
    await prisma.fileLink.deleteMany({ where: { file: { organizationId: orgId } } });
    await prisma.file.deleteMany({ where: { organizationId: orgId } });
    await prisma.consumptionDistribution.deleteMany({ where: { slot: event } });
    await prisma.consumptionSlot.deleteMany({ where: event });
    await prisma.vendorCrew.deleteMany({ where: event });
    await prisma.vendor.deleteMany({ where: { organizationId: orgId } });
    await prisma.requisitionEvent.deleteMany({ where: { requisition: event } });
    await prisma.requisitionItem.deleteMany({ where: { requisition: event } });
    await prisma.requisition.deleteMany({ where: event });
    await prisma.volunteerShift.deleteMany({ where: { shift: event } });
    await prisma.shift.deleteMany({ where: event });
    await prisma.volunteer.deleteMany({ where: event });
    await prisma.division.deleteMany({ where: event });
    await prisma.event.deleteMany({ where: { organizationId: orgId } });
    await prisma.organizationMember.deleteMany({ where: { organizationId: orgId } });
    await prisma.organization.delete({ where: { id: orgId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  describe('RequisitionService', () => {
    it('creates a new requisition in DRAFT status and writes audit log', async () => {
      const created = await RequisitionService.createRequisition(
        headAcaraActor,
        eventId,
        {
          title: 'Kebutuhan Kabel Roll 50m untuk Area Sound',
          fromDivisionId: divAcaraId,
          toDivisionId: divLogistikId,
          priority: 'MEDIUM',
          items: [{ name: 'Kabel Roll 50 Meter', quantity: 4, unit: 'rol' }],
        },
        false
      );

      expect(created.id).toBeDefined();
      expect(created.status).toBe('DRAFT');
      expect(created.code).toMatch(/^REQ-/);

      // Verify audit log
      const audit = await prisma.auditLog.findFirst({
        where: { entityType: 'Requisition', entityId: created.id },
      });
      expect(audit).toBeDefined();
      expect(audit?.action).toBe('requisition.created');
    });

    it('requires reject reason to have at least 10 characters', async () => {
      const created = await RequisitionService.createRequisition(
        headAcaraActor,
        eventId,
        {
          title: 'Kebutuhan Tenda Tambahan',
          fromDivisionId: divAcaraId,
          toDivisionId: divLogistikId,
          priority: 'HIGH',
          items: [{ name: 'Tenda Sarnafil', quantity: 2, unit: 'unit' }],
        },
        true // Directly SUBMITTED
      );

      // Reject with short reason fails
      await expect(
        RequisitionService.transitionStatus(headLogistikActor, created.id, 'REJECTED', 'batal')
      ).rejects.toThrow();

      // Reject with valid reason succeeds
      const rejected = await RequisitionService.transitionStatus(
        headLogistikActor,
        created.id,
        'REJECTED',
        'Stok tenda sudah habis teralokasikan untuk area registrasi.'
      );
      expect(rejected.status).toBe('REJECTED');
    });

    it('follows full lifecycle: SUBMITTED -> APPROVED -> IN_PROGRESS -> FULFILLED -> CLOSED', async () => {
      const req = await RequisitionService.createRequisition(
        headAcaraActor,
        eventId,
        {
          title: 'Kursi Lipat VIP 20 Pcs',
          fromDivisionId: divAcaraId,
          toDivisionId: divLogistikId,
          priority: 'LOW',
          items: [{ name: 'Kursi Chitose', quantity: 20, unit: 'buah' }],
        },
        true // SUBMITTED
      );

      const approved = await RequisitionService.transitionStatus(headLogistikActor, req.id, 'APPROVED');
      expect(approved.status).toBe('APPROVED');

      const inProgress = await RequisitionService.transitionStatus(headLogistikActor, req.id, 'IN_PROGRESS');
      expect(inProgress.status).toBe('IN_PROGRESS');

      const fulfilled = await RequisitionService.transitionStatus(headLogistikActor, req.id, 'FULFILLED');
      expect(fulfilled.status).toBe('FULFILLED');

      const closed = await RequisitionService.transitionStatus(headAcaraActor, req.id, 'CLOSED');
      expect(closed.status).toBe('CLOSED');
    });
  });

  describe('VolunteerService', () => {
    it('checks in approved volunteer and prevents duplicate check-in on the same day', async () => {
      // Pick an approved volunteer
      const vol = await prisma.volunteer.findFirst({
        where: { eventId, registrationStatus: 'APPROVED' },
      });
      expect(vol).toBeDefined();

      const firstCheckIn = await VolunteerService.checkInVolunteer(ownerActor, vol!.code);
      expect(firstCheckIn.volunteer).toBeDefined();

      // Second check-in should show warning with existing checkin time
      const secondCheckIn = await VolunteerService.checkInVolunteer(ownerActor, vol!.code);
      expect(secondCheckIn.alreadyCheckedIn).toBe(true);
      expect(secondCheckIn.message).toContain('sudah check-in');
    });

    it('rejects check-in for REJECTED volunteer', async () => {
      const rejectedVol = await prisma.volunteer.findFirst({
        where: { eventId, registrationStatus: 'REJECTED' },
      });
      expect(rejectedVol).toBeTruthy();
      await expect(VolunteerService.checkInVolunteer(ownerActor, rejectedVol!.code)).rejects.toThrow('DITOLAK');
    });
  });

  describe('ConsumptionService', () => {
    it('prevents meal distribution if volunteer has not checked in', async () => {
      const slot = await prisma.consumptionSlot.findFirst({
        where: { eventId, status: 'OPEN' },
      });
      expect(slot).toBeDefined();

      // Create dummy un-checked-in volunteer
      const unCheckedVol = await prisma.volunteer.create({
        data: {
          organizationId: orgId,
          eventId,
          code: `VOL-9${Date.now().toString().slice(-3)}`,
          fullName: 'Test Unchecked Vol',
          registrationStatus: 'APPROVED',
        },
      });

      await expect(
        ConsumptionService.distributeMeal(headKonsumsiActor, {
          slotId: slot!.id,
          recipientType: 'VOLUNTEER',
          recipientId: unCheckedVol.id,
        })
      ).rejects.toThrow('belum melakukan check-in');
    });

    it('distributes meal to checked-in recipient and rejects duplicate distribution', async () => {
      const slot = await prisma.consumptionSlot.findFirst({
        where: { eventId, status: 'OPEN', label: 'Sarapan Pagi Hari 1' },
      });
      expect(slot).toBeDefined();

      // Find and check in an approved volunteer
      const testVol = await prisma.volunteer.findFirst({
        where: { eventId, registrationStatus: 'APPROVED' },
      });
      expect(testVol).toBeDefined();
      await VolunteerService.checkInVolunteer(ownerActor, testVol!.code);
      const vol = testVol!;

      // Delete existing distribution for this test slot if any
      await prisma.consumptionDistribution.deleteMany({
        where: { slotId: slot!.id, recipientId: vol.id },
      });

      const initialServed = (await prisma.consumptionSlot.findUnique({ where: { id: slot!.id } }))!.servedCount;

      const res = await ConsumptionService.distributeMeal(headKonsumsiActor, {
        slotId: slot!.id,
        recipientType: 'VOLUNTEER',
        recipientId: vol.id,
        quantity: 1,
      });

      expect(res.success).toBe(true);
      expect(res.servedCount).toBe(initialServed + 1);

      // Attempt second distribution to same person on same slot -> MUST reject ALREADY_SERVED
      await expect(
        ConsumptionService.distributeMeal(headKonsumsiActor, {
          slotId: slot!.id,
          recipientType: 'VOLUNTEER',
          recipientId: vol.id,
          quantity: 1,
        })
      ).rejects.toThrow('Penerima sudah mendapatkan makanan');
    });

    it('handles idempotent distribution with clientOpId', async () => {
      const slot = await prisma.consumptionSlot.findFirst({
        where: { eventId, status: 'OPEN' },
      });
      const clientOpId = randomUUID();

      // Test with volunteer crew (who does not require volunteer shift check-in)
      const crew = await prisma.vendorCrew.findFirst({ where: { eventId } });
      expect(crew).toBeDefined();

      // Clean up if already exists
      await prisma.consumptionDistribution.deleteMany({
        where: { slotId: slot!.id, recipientId: crew!.id },
      });

      const firstCall = await ConsumptionService.distributeMeal(headKonsumsiActor, {
        slotId: slot!.id,
        recipientType: 'VENDOR_CREW',
        recipientId: crew!.id,
        clientOpId,
      });
      expect(firstCall.success).toBe(true);

      // Second call with same clientOpId returns idempotently without error
      const secondCall = await ConsumptionService.distributeMeal(headKonsumsiActor, {
        slotId: slot!.id,
        recipientType: 'VENDOR_CREW',
        recipientId: crew!.id,
        clientOpId,
      });
      expect(secondCall.idempotent).toBe(true);
    });
  });

  describe('BenefitService', () => {
    it('follows UNPAID → PROCESSING → PAID with a proof file and writes audit log (Rule B8)', async () => {
      const benefit = await prisma.benefit.findFirst({
        where: { eventId, kind: 'FEE', status: 'UNPAID' },
      });

      expect(benefit).toBeTruthy();
      {
        const proof = await prisma.file.create({
          data: {
            organizationId: orgId,
            storageKey: `test/${randomUUID()}.pdf`,
            originalName: 'bukti-transfer.pdf',
            mimeType: 'application/pdf',
            sizeBytes: BigInt(1024),
            sha256: 'test',
            uploadedBy: ownerActor.userId,
          },
        });

        // Jumping straight from UNPAID to PAID is not allowed
        await expect(BenefitService.disburseFee(ownerActor, benefit!.id, proof.id)).rejects.toThrow('diproses dulu');

        await BenefitService.markProcessing(ownerActor, [benefit!.id]);
        const disbursed = await BenefitService.disburseFee(ownerActor, benefit!.id, proof.id);
        expect(disbursed.status).toBe('PAID');
        expect(disbursed.proofFileId).toBe(proof.id);
        expect(disbursed.paidAt).toBeTruthy();

        const audit = await prisma.auditLog.findFirst({
          where: { entityType: 'Benefit', entityId: benefit!.id, action: 'benefit.disbursed' },
        });
        expect(audit).toBeDefined();
      }
    });

    it('rejects fee disbursement by non-owner non-manager (e.g. Volunteer or Division Head)', async () => {
      const benefit = await prisma.benefit.findFirst({
        where: { eventId, kind: 'FEE' },
      });

      expect(benefit).toBeTruthy();
      if (benefit) {
        await expect(
          BenefitService.disburseFee(headAcaraActor, benefit.id, randomUUID())
        ).rejects.toThrow();

        await expect(
          BenefitService.disburseFee(volunteerActor, benefit.id, randomUUID())
        ).rejects.toThrow();
      }
    });
  });

  describe('Tenant Isolation (Rule C1)', () => {
    it('strictly forbids actor from another tenant organization', async () => {
      const foreignActor: Actor = {
        userId: 'user-foreign',
        organizationId: '00000000-0000-0000-0000-000000000099',
        orgRole: 'OWNER',
        eventId,
      };

      await expect(
        RequisitionService.getRequisitions(foreignActor, eventId)
      ).rejects.toThrow('FORBIDDEN');

      await expect(
        VolunteerService.getVolunteers(foreignActor, eventId)
      ).rejects.toThrow('FORBIDDEN');

      await expect(
        ConsumptionService.getSlots(foreignActor, eventId)
      ).rejects.toThrow('FORBIDDEN');

      await expect(
        BenefitService.getBenefits(foreignActor, eventId)
      ).rejects.toThrow('FORBIDDEN');
    });
  });
});
