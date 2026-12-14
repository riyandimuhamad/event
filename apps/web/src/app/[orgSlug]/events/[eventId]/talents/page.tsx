import React from 'react';
import { getCurrentActor } from '@/lib/auth/session';
import { requireRead } from '@/lib/auth/guard';
import { prisma } from '@eventops/db';
import { TalentsClient } from '@/components/features/TalentsClient';

interface TalentsPageProps {
  params: {
    orgSlug: string;
    eventId: string;
  };
}

export default async function TalentsPage({ params }: TalentsPageProps) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  requireRead(actor, 'talent', params.eventId);
  const rawTalents = await prisma.talent.findMany({
    // Talent managers only see their own talent.
    where: { eventId: params.eventId, ...(actor.eventRole === 'TALENT_MANAGER' ? { id: actor.talentId || '' } : {}) },
    include: {
      shows: { orderBy: { startsAt: 'asc' } },
      communications: { orderBy: { occurredAt: 'desc' }, take: 30 },
    },
    orderBy: { name: 'asc' },
  });

  const talents = rawTalents.map((tlt) => ({
    id: tlt.id,
    name: tlt.name,
    category: tlt.category,
    managementName: tlt.managementName,
    managementContact: tlt.managementContact,
    managementEmail: tlt.managementEmail,
    riderNotes: tlt.riderNotes,
    fee: tlt.fee ? Number(tlt.fee) : null,
    contractStatus: tlt.contractStatus,
    shows: tlt.shows.map((s) => ({
      id: s.id,
      stageName: s.stageName,
      startsAt: s.startsAt.toISOString(),
      endsAt: s.endsAt.toISOString(),
    })),
    communications: tlt.communications.map((c) => ({
      id: c.id,
      channel: c.channel as 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'IN_PERSON',
      summary: c.summary,
      occurredAt: c.occurredAt.toISOString(),
    })),
  }));

  return (
    <TalentsClient
      initialTalents={talents}
      actor={actor}
      orgSlug={params.orgSlug}
      eventId={params.eventId}
    />
  );
}
