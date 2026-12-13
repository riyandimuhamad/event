import React from 'react';
import { notFound } from 'next/navigation';
import { prisma } from '@eventops/db';
import { loadShellContext } from '@/lib/auth/page-context';
import { AppShell } from '@/components/features/AppShell';
import { ToastProvider } from '@/components/ui/Toast';

interface EventLayoutProps {
  children: React.ReactNode;
  params: { orgSlug: string; eventId: string };
}

export default async function EventLayout({ children, params }: EventLayoutProps) {
  const { actor, org, events, user, organizations } = await loadShellContext(params.orgSlug, params.eventId);

  const event = await prisma.event.findFirst({
    where: { id: params.eventId, organizationId: org.id, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!event) notFound();

  return (
    <ToastProvider>
      <AppShell orgSlug={org.slug} orgName={org.name} event={event} events={events} organizations={organizations} actor={actor} user={user}>
        {children}
      </AppShell>
    </ToastProvider>
  );
}
