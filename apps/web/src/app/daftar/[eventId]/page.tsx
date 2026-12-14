import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CalendarDays, MapPin } from 'lucide-react';
import { RegistrationService } from '@/server/services/registration.service';
import { VolunteerSignupForm } from '@/components/features/volunteer-signup-form';
import { Logo } from '@/components/ui/logo';
import { formatDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { eventId: string } }): Promise<Metadata> {
  const event = await RegistrationService.publicEvent(params.eventId);
  return { title: event ? `Daftar volunteer · ${event.name}` : 'Pendaftaran volunteer' };
}

export default async function VolunteerSignupPage({ params }: { params: { eventId: string } }) {
  const event = await RegistrationService.publicEvent(params.eventId);
  if (!event) notFound();

  const sameDay = formatDate(event.startsAt) === formatDate(event.endsAt);

  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto max-w-xl px-5 py-8 sm:py-12">
        <p className="text-[12.5px] font-medium text-text-muted">{event.organization.name}</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-text">{event.name}</h1>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" />
            {sameDay ? formatDate(event.startsAt) : `${formatDate(event.startsAt)} – ${formatDate(event.endsAt)}`}
          </span>
          {event.venueName && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" />
              {event.venueName}
            </span>
          )}
        </div>
        {event.description && <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-text">{event.description}</p>}

        <div className="card mt-7 p-5 sm:p-6">
          {event.registrationOpen ? (
            <>
              <h2 className="text-[16px] font-semibold text-text">Daftar jadi volunteer</h2>
              {event.registrationNote ? (
                <p className="mt-1 whitespace-pre-wrap text-[13px] text-text-muted">{event.registrationNote}</p>
              ) : (
                <p className="mt-1 text-[13px] text-text-muted">Panitia akan meninjau pendaftaran Anda dan menghubungi lewat WhatsApp atau email.</p>
              )}
              <div className="mt-5">
                <VolunteerSignupForm eventId={event.id} divisions={event.divisions} />
              </div>
            </>
          ) : (
            <div className="py-6 text-center">
              <h2 className="text-[16px] font-semibold text-text">Pendaftaran ditutup</h2>
              <p className="mt-1 text-[13px] text-text-muted">Pendaftaran volunteer untuk event ini sedang tidak dibuka.</p>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-center gap-2 text-[12px] text-text-subtle">
          <span>Dikelola dengan</span>
          <Logo className="scale-90" />
        </div>
      </div>
    </main>
  );
}
