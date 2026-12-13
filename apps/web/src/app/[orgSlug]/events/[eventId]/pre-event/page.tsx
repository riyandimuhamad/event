import React from 'react';
import { notFound } from 'next/navigation';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { InventoryService } from '@/server/services/inventory.service';
import { PreEventClient } from '@/components/features/PreEventClient';

interface PreEventPageProps {
  params: { orgSlug: string; eventId: string };
}

export default async function PreEventPage({ params }: PreEventPageProps) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  if (!RbacGuard.can(actor, 'read', 'logistics', { organizationId: actor.organizationId, eventId: params.eventId })) {
    notFound();
  }
  const overview = await InventoryService.getOverview(actor, params.eventId);
  const canWrite = RbacGuard.can(actor, 'write', 'logistics', { organizationId: actor.organizationId, eventId: params.eventId });

  return (
    <PreEventClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      canWrite={canWrite}
      items={overview.items.map((i) => ({
        id: i.id,
        category: i.category,
        name: i.name,
        variant: i.variant,
        totalStock: i.totalStock,
        distributed: i.distributed,
      }))}
      shirtDemand={overview.shirtDemand}
      recent={overview.recent.map((r) => ({
        id: r.id,
        itemName: r.itemName,
        takenAt: r.takenAt ? r.takenAt.toISOString() : null,
        volunteerName: r.volunteer?.fullName || '-',
        volunteerCode: r.volunteer?.code || '',
      }))}
    />
  );
}
