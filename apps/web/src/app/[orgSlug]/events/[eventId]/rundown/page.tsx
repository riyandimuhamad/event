import React from 'react';
import { prisma } from '@eventops/db';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { RundownService } from '@/server/services/rundown.service';
import { RundownClient } from '@/components/features/RundownClient';

export default async function RundownPage({ params }: { params: { orgSlug: string; eventId: string } }) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'rundown', params.eventId);
  const ctx = { organizationId: actor.organizationId, eventId: params.eventId };
  const [items, divisions, event] = await Promise.all([
    RundownService.list(actor, params.eventId),
    prisma.division.findMany({ where: { eventId: params.eventId, deletedAt: null }, select: { id: true, name: true, code: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.event.findUniqueOrThrow({ where: { id: params.eventId }, select: { name: true, startsAt: true } }),
  ]);
  return (
    <RundownClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      eventName={event.name}
      eventStart={event.startsAt.toISOString()}
      initialItems={JSON.parse(JSON.stringify(items))}
      divisions={divisions}
      canWrite={RbacGuard.can(actor, 'write', 'rundown', ctx)}
    />
  );
}
