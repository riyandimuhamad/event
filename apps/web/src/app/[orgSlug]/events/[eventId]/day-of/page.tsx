import React from 'react';
import { notFound } from 'next/navigation';
import { prisma } from '@eventops/db';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { ConsumptionService } from '@/server/services/consumption.service';
import { DayOfClient } from '@/components/features/DayOfClient';
import { jakartaDay } from '@/lib/format';

interface DayOfPageProps {
  params: { orgSlug: string; eventId: string };
}

export default async function DayOfPage({ params }: DayOfPageProps) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  const ctx = { organizationId: actor.organizationId, eventId: params.eventId };
  const canReadConsumption = RbacGuard.can(actor, 'read', 'consumption', ctx);
  const canCheckIn = RbacGuard.can(actor, 'write', 'checkin', ctx);
  if (!canReadConsumption && !canCheckIn) notFound();

  const rawSlots = canReadConsumption ? await ConsumptionService.getSlots(actor, params.eventId) : [];
  const firstSlot = rawSlots.find((s) => s.status === 'OPEN') || rawSlots[0];
  const recipients = firstSlot ? await ConsumptionService.getSlotRecipients(actor, params.eventId, firstSlot.id) : [];

  const startOfToday = new Date(`${jakartaDay()}T00:00:00+07:00`);
  const [approvedCount, todayCheckIns] = await Promise.all([
    prisma.volunteer.count({ where: { eventId: params.eventId, deletedAt: null, registrationStatus: 'APPROVED' } }),
    prisma.volunteerShift.findMany({
      where: { checkedInAt: { gte: startOfToday }, volunteer: { eventId: params.eventId, deletedAt: null } },
      orderBy: { checkedInAt: 'desc' },
      select: {
        id: true,
        checkedInAt: true,
        checkedOutAt: true,
        shift: { select: { name: true } },
        volunteer: { select: { id: true, code: true, fullName: true } },
      },
    }),
  ]);
  const crews = canCheckIn
    ? await prisma.vendorCrew.findMany({
        where: { eventId: params.eventId, status: 'ACTIVE', vendor: { organizationId: actor.organizationId, deletedAt: null } },
        include: { vendor: { select: { name: true } }, attendances: { orderBy: { checkedInAt: 'desc' }, take: 1 } },
        orderBy: [{ vendor: { name: 'asc' } }, { fullName: 'asc' }],
      })
    : [];
  const uniqueToday = new Set(todayCheckIns.map((c) => c.volunteer.id));

  const isManager = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';

  return (
    <DayOfClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      canCheckIn={canCheckIn}
      canServe={RbacGuard.can(actor, 'write', 'consumption', ctx)}
      canReopen={isManager}
      approvedCount={approvedCount}
      checkedInToday={uniqueToday.size}
      recentCheckIns={todayCheckIns.slice(0, 12).map((c) => ({
        id: c.id,
        code: c.volunteer.code,
        fullName: c.volunteer.fullName,
        shiftName: c.shift.name,
        checkedInAt: c.checkedInAt!.toISOString(),
        checkedOutAt: c.checkedOutAt ? c.checkedOutAt.toISOString() : null,
      }))}
      crews={crews.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        role: c.role,
        vendorName: c.vendor.name,
        checkedInAt: c.attendances[0]?.checkedInAt?.toISOString() || null,
        checkedOutAt: c.attendances[0]?.checkedOutAt?.toISOString() || null,
      }))}
      slots={rawSlots.map((s) => ({
        id: s.id,
        kind: s.kind,
        label: s.label,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        targetRecipients: s.targetRecipients,
        servedCount: s.servedCount,
        status: s.status,
      }))}
      initialSlotId={firstSlot?.id || ''}
      initialRecipients={recipients}
    />
  );
}
