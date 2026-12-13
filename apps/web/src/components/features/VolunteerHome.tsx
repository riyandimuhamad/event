import React from 'react';
import { CalendarDays, MapPin, CheckCircle2, Clock, Package, Award, Banknote } from 'lucide-react';
import { prisma } from '@eventops/db';
import { Badge, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate, formatRupiah, formatTime, jakartaDay } from '@/lib/format';
import { MyIdCardButton } from './my-id-card-button';

/** Personal overview for a volunteer: their ID, shifts, attendance, equipment and benefits. */
export async function VolunteerHome({ userId, eventId }: { userId: string; eventId: string }) {
  const volunteer = await prisma.volunteer.findFirst({
    where: { userId, eventId, deletedAt: null },
    include: {
      division: { select: { name: true } },
      event: { select: { name: true, startsAt: true, endsAt: true, venueName: true } },
      shifts: { include: { shift: true }, orderBy: { shift: { startsAt: 'asc' } } },
    },
  });

  if (!volunteer) {
    return (
      <Card>
        <EmptyState title="Data volunteer tidak ditemukan" description="Hubungi panitia untuk menautkan akun ini ke pendaftaran volunteer." />
      </Card>
    );
  }

  const [items, benefits] = await Promise.all([
    prisma.inventoryDistribution.findMany({
      where: { recipientType: 'VOLUNTEER', recipientId: volunteer.id, status: 'TAKEN' },
      include: { inventoryItem: { select: { name: true } } },
    }),
    prisma.benefit.findMany({ where: { eventId, recipientType: 'VOLUNTEER', recipientId: volunteer.id } }),
  ]);
  const fee = benefits.find((b) => b.kind === 'FEE');
  const cert = benefits.find((b) => b.kind === 'CERTIFICATE');
  const today = jakartaDay();
  const todayCheckIn = volunteer.shifts.find((s) => s.checkedInAt && jakartaDay(s.checkedInAt) === today);
  const nextShift = volunteer.shifts.find((s) => s.shift.endsAt > new Date()) || volunteer.shifts[0];
  const firstName = volunteer.fullName.split(' ')[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Halo, ${firstName}`}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{formatDate(volunteer.event.startsAt)} – {formatDate(volunteer.event.endsAt)}</span>
            {volunteer.event.venueName && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{volunteer.event.venueName}</span>}
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="space-y-4 p-5">
            <div className="text-xs font-medium uppercase tracking-wide text-text-muted">{volunteer.event.name}</div>
            <div>
              <div className="text-lg font-semibold text-text">{volunteer.fullName}</div>
              <div className="text-sm text-text-muted">{volunteer.division?.name || 'Belum ada divisi'}</div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3 py-2.5">
              <span className="text-sm text-text-muted">Kode volunteer</span>
              <span className="font-mono text-base font-semibold text-text">{volunteer.code}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge context="volunteer" status={volunteer.registrationStatus} />
              {todayCheckIn && <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Check-in {formatTime(todayCheckIn.checkedInAt!)}</Badge>}
            </div>
            {volunteer.registrationStatus === 'APPROVED' ? (
              <MyIdCardButton
                eventName={volunteer.event.name}
                volunteer={{ code: volunteer.code, fullName: volunteer.fullName, divisionName: volunteer.division?.name || null, shiftName: nextShift?.shift.name || null }}
              />
            ) : (
              <p className="text-sm text-text-muted">ID card tersedia setelah pendaftaranmu diterima panitia.</p>
            )}
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Jadwal shift" description="Tunjukkan kode atau QR di ID card saat check-in." />
            <div className="px-5 pb-4">
              {volunteer.shifts.length === 0 ? (
                <p className="text-sm text-text-muted">Kamu belum ditugaskan ke shift. Panitia divisi akan mengaturnya.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {volunteer.shifts.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-text">{s.shift.name}</div>
                        <div className="text-xs text-text-muted">
                          {formatDate(s.shift.startsAt)} · {formatTime(s.shift.startsAt)}–{formatTime(s.shift.endsAt)}
                        </div>
                      </div>
                      {s.checkedInAt ? (
                        <Badge tone="success">Hadir {formatTime(s.checkedInAt)}</Badge>
                      ) : (
                        <Badge icon={<Clock className="h-3 w-3" />}>Terjadwal</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <Card>
              <CardHeader title="Perlengkapan" />
              <div className="px-5 pb-4 text-sm">
                {items.length === 0 ? (
                  <p className="flex items-start gap-2 text-text-muted"><Package className="h-4 w-4 shrink-0" /> Belum diambil. Ambil di pos logistik dengan kode volunteer.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {items.map((i) => (
                      <li key={i.id} className="flex items-center gap-2 text-text"><CheckCircle2 className="h-4 w-4 text-success" />{i.inventoryItem.name}</li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Fee & sertifikat" />
              <div className="space-y-2.5 px-5 pb-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-text-muted"><Banknote className="h-4 w-4" />{fee ? formatRupiah(Number(fee.amount || 0)) : 'Fee'}</span>
                  {fee ? <StatusBadge context="benefit" status={fee.status} /> : <span className="text-text-muted">Setelah acara</span>}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-text-muted"><Award className="h-4 w-4" />Sertifikat</span>
                  {cert ? <StatusBadge context="certificate" status={cert.status} /> : <span className="text-text-muted">Setelah acara</span>}
                </div>
                {cert?.certificateNumber && <div className="font-mono text-xs text-text-muted">{cert.certificateNumber}</div>}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
