import React from 'react';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { IncidentService } from '@/server/services/incident.service';
import { IncidentsClient } from '@/components/features/IncidentsClient';

export default async function IncidentsPage({ params }: { params: { orgSlug: string; eventId: string } }) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'incident', params.eventId);
  const items = await IncidentService.list(actor, params.eventId);
  return (
    <IncidentsClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      initialItems={JSON.parse(JSON.stringify(items))}
      canWrite={RbacGuard.can(actor, 'write', 'incident', { organizationId: actor.organizationId, eventId: params.eventId })}
    />
  );
}
