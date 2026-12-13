import React, { Suspense } from 'react';
import { prisma } from '@eventops/db';
import { loadShellContext } from '@/lib/auth/page-context';
import { EventService } from '@/server/services/event.service';
import { EventsClient, EventData } from '@/components/features/EventsClient';
import { AppShell } from '@/components/features/AppShell';
import { ToastProvider } from '@/components/ui/Toast';

export default async function OrganizationEventsPage({ params }: { params: { orgSlug: string } }) {
  const { actor, org, events, user, organizations } = await loadShellContext(params.orgSlug);
  const [rawEvents, teamCount] = await Promise.all([
    EventService.getEvents(actor),
    prisma.organizationMember.count({ where: { organizationId: actor.organizationId } }),
  ]);

  const initialEvents: EventData[] = rawEvents.map((ev) => ({
    id: ev.id,
    name: ev.name,
    slug: ev.slug,
    description: ev.description,
    venueName: ev.venueName,
    venueAddress: ev.venueAddress,
    startsAt: ev.startsAt.toISOString(),
    endsAt: ev.endsAt.toISOString(),
    status: ev.status,
    currentPhase: ev.currentPhase,
    expectedAttendees: ev.expectedAttendees,
    divisionsCount: ev.divisions?.length || 0,
    volunteersCount: ev.volunteers?.length || 0,
    committeeCount: ev.committeeMembers?.length || 0,
    shiftsCount: ev.shifts?.length || 0,
  }));

  return (
    <ToastProvider>
      <AppShell orgSlug={org.slug} orgName={org.name} event={null} events={events} organizations={organizations} actor={actor} user={user}>
        <Suspense>
          <EventsClient initialEvents={initialEvents} actor={actor} orgSlug={org.slug} orgName={org.name} teamCount={teamCount} />
        </Suspense>
      </AppShell>
    </ToastProvider>
  );
}
