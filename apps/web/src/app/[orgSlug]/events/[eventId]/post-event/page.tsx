import React from 'react';
import { notFound } from 'next/navigation';
import { prisma } from '@eventops/db';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { BenefitService } from '@/server/services/benefit.service';
import { PostEventClient } from '@/components/features/PostEventClient';

interface PostEventPageProps {
  params: { orgSlug: string; eventId: string };
}

export default async function PostEventPage({ params }: PostEventPageProps) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  if (!RbacGuard.can(actor, 'read', 'benefit', { organizationId: actor.organizationId, eventId: params.eventId })) {
    notFound();
  }

  const [rawBenefits, eligibleIds, event] = await Promise.all([
    BenefitService.getBenefits(actor, params.eventId),
    BenefitService.getEligibleVolunteerIds(params.eventId),
    prisma.event.findUniqueOrThrow({
      where: { id: params.eventId },
      select: { name: true, startsAt: true, endsAt: true, venueName: true, organization: { select: { name: true } } },
    }),
  ]);

  const withCertificate = new Set(rawBenefits.filter((b) => b.kind === 'CERTIFICATE').map((b) => b.recipientId));
  const pendingGeneration = eligibleIds.filter((id) => !withCertificate.has(id)).length;
  const canManage = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN' || actor.eventRole === 'EVENT_MANAGER';

  return (
    <PostEventClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      canManage={canManage}
      pendingGeneration={pendingGeneration}
      event={{
        name: event.name,
        organizationName: event.organization.name,
        venueName: event.venueName,
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt.toISOString(),
      }}
      benefits={rawBenefits.map((b) => ({
        id: b.id,
        recipientId: b.recipientId,
        recipientName: b.recipientName,
        recipientCode: b.recipientCode,
        recipientDivision: b.recipientDivision,
        attended: b.attended,
        kind: b.kind,
        amount: b.amountNumber,
        status: b.status,
        paidAt: b.paidAt ? b.paidAt.toISOString() : null,
        proofFileId: b.proofFileId,
        certificateNumber: b.certificateNumber,
      }))}
    />
  );
}
