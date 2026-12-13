import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { prisma } from '@eventops/db';
import { loadShellContext } from '@/lib/auth/page-context';
import { MembershipService } from '@/server/services/membership.service';
import { AppShell } from '@/components/features/AppShell';
import { SettingsClient } from '@/components/features/SettingsClient';
import { ToastProvider } from '@/components/ui/Toast';

export const metadata: Metadata = { title: 'Pengaturan · EventOps' };

export default async function SettingsPage({ params }: { params: { orgSlug: string } }) {
  const { actor, org, events, user, organizations } = await loadShellContext(params.orgSlug);
  const canManage = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN';

  const [members, me] = await Promise.all([
    canManage ? MembershipService.listMembers(actor) : Promise.resolve([]),
    prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { fullName: true, email: true, phone: true } }),
  ]);

  return (
    <ToastProvider>
      <AppShell orgSlug={org.slug} orgName={org.name} event={null} events={events} organizations={organizations} actor={actor} user={user}>
        <Suspense>
          <SettingsClient
            orgSlug={org.slug}
            org={{ name: org.name, description: org.description || '' }}
            canManage={canManage}
            isOwner={actor.orgRole === 'OWNER'}
            currentUserId={actor.userId}
            members={members.map((m) => ({
              ...m,
              joinedAt: m.joinedAt.toISOString(),
              lastLoginAt: m.lastLoginAt ? m.lastLoginAt.toISOString() : null,
            }))}
            me={{ fullName: me.fullName, email: me.email, phone: me.phone || '' }}
          />
        </Suspense>
      </AppShell>
    </ToastProvider>
  );
}
