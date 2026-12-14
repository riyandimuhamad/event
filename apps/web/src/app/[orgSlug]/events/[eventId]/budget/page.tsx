import React from 'react';
import { prisma } from '@eventops/db';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { BudgetService } from '@/server/services/budget.service';
import { BudgetClient } from '@/components/features/BudgetClient';

export default async function BudgetPage({ params }: { params: { orgSlug: string; eventId: string } }) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'budget', params.eventId);
  const [overview, divisions] = await Promise.all([
    BudgetService.overview(actor, params.eventId),
    prisma.division.findMany({ where: { eventId: params.eventId, deletedAt: null }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } }),
  ]);
  return (
    <BudgetClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      initial={JSON.parse(JSON.stringify(overview))}
      divisions={divisions}
      canWrite={RbacGuard.can(actor, 'write', 'budget', { organizationId: actor.organizationId, eventId: params.eventId })}
    />
  );
}
