import React from 'react';
import { RbacGuard } from '@eventops/shared';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { ReportService } from '@/server/services/report.service';
import { ReportClient } from '@/components/features/ReportClient';

export default async function ReportPage({ params }: { params: { orgSlug: string; eventId: string } }) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'report', params.eventId);
  const [summary, activity] = await Promise.all([ReportService.summary(actor, params.eventId), ReportService.activity(actor, params.eventId)]);
  const ctx = { organizationId: actor.organizationId, eventId: params.eventId };
  const can = (r: Parameters<typeof RbacGuard.can>[2]) => RbacGuard.can(actor, 'read', r, ctx);
  return (
    <ReportClient
      orgSlug={params.orgSlug}
      eventId={params.eventId}
      summary={JSON.parse(JSON.stringify(summary))}
      initialActivity={JSON.parse(JSON.stringify(activity))}
      exports={{
        volunteers: can('volunteer'),
        attendance: can('checkin'),
        benefits: can('benefit'),
        tasks: can('task'),
        incidents: can('incident'),
        budget: can('budget'),
        rundown: can('rundown'),
      }}
    />
  );
}
