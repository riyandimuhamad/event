import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  CalendarDays,
  MapPin,
  CheckCircle2,
  Circle,
  ArrowRight,
  Users,
  UserCheck,
  ClipboardList,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { prisma } from '@eventops/db';
import { getCurrentActor } from '@/lib/auth/session';
import { EventService } from '@/server/services/event.service';
import { Badge, Card, CardHeader, PageHeader, Progress, StatCard, EmptyState } from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/format';
import { VolunteerHome } from '@/components/features/VolunteerHome';
import { auditActionLabel, auditSubject, relativeTime } from '@/lib/audit-labels';

interface OverviewPageProps {
  params: { orgSlug: string; eventId: string };
}

const PHASES = [
  { key: 'PRE_EVENT', label: 'Pra-event' },
  { key: 'DAY_OF', label: 'Hari H' },
  { key: 'POST_EVENT', label: 'Pasca-event' },
];

const REQ_STATUS_ORDER = ['DRAFT', 'SUBMITTED', 'APPROVED', 'IN_PROGRESS', 'FULFILLED', 'CLOSED', 'REJECTED'];

function timeRange(start: Date, end: Date) {
  const f = (d: Date) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  return `${f(start)}–${f(end)}`;
}

export default async function OverviewPage({ params }: OverviewPageProps) {
  const actor = await getCurrentActor(params.orgSlug, params.eventId);
  const home = `/${params.orgSlug}/events/${params.eventId}`;

  // Volunteers get a personal page; external partners go straight to their own module.
  if (actor.eventRole === 'VOLUNTEER') return <VolunteerHome userId={actor.userId} eventId={params.eventId} />;
  if (actor.eventRole === 'SPONSOR_REP') redirect(`${home}/sponsors`);
  if (actor.eventRole === 'TALENT_MANAGER') redirect(`${home}/talents`);
  if (actor.eventRole === 'VENDOR_ADMIN' || actor.eventRole === 'VENDOR_CREW') redirect(`${home}/vendors`);

  const data = await EventService.getEventDashboard(actor, params.eventId);
  const { event, metrics, slots, requisitionsByStatus, divisions, upcomingShows, auditLogs } = data;

  const base = `/${params.orgSlug}/events/${params.eventId}`;
  const isManager = actor.eventRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';

  const [committeeCount, shiftCount, inventoryCount] = isManager
    ? await Promise.all([
        prisma.committeeMember.count({ where: { eventId: event.id, deletedAt: null } }),
        prisma.shift.count({ where: { eventId: event.id } }),
        prisma.inventoryItem.count({ where: { eventId: event.id } }),
      ])
    : [0, 0, 0];

  const setupSteps = [
    { done: divisions.length > 0, label: 'Susun divisi dan tunjuk kepala divisi', href: `${base}/divisions` },
    { done: committeeCount > 0, label: 'Tambahkan panitia ke setiap divisi', href: `${base}/committee` },
    { done: metrics.totalVolunteers > 0, label: 'Daftarkan atau impor volunteer', href: `${base}/volunteers` },
    { done: shiftCount > 0, label: 'Buat shift kerja volunteer', href: `${base}/volunteers` },
    { done: inventoryCount > 0, label: 'Catat stok kaos dan ID card', href: `${base}/pre-event` },
    { done: slots.length > 0, label: 'Siapkan slot konsumsi hari H', href: `${base}/day-of` },
  ];
  const setupDone = setupSteps.filter((s) => s.done).length;
  const showSetup = isManager && setupDone < setupSteps.length;

  const phaseIndex = Math.max(0, PHASES.findIndex((p) => p.key === event.currentPhase));
  const maxReq = Math.max(1, ...Object.values(requisitionsByStatus));

  return (
    <div className="space-y-6">
      <PageHeader
        title={event.name}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4" />
              {formatDate(event.startsAt)} – {formatDate(event.endsAt)}
            </span>
            {event.venueName && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                {event.venueName}
              </span>
            )}
          </span>
        }
        actions={<StatusBadge status={event.status} context="event" />}
      />

      {/* Phase stepper */}
      <Card className="px-5 py-4">
        <ol className="grid grid-cols-3 gap-2">
          {PHASES.map((p, i) => {
            const state = event.currentPhase === 'CLOSED' || i < phaseIndex ? 'done' : i === phaseIndex ? 'current' : 'next';
            return (
              <li key={p.key} className="min-w-0">
                <div
                  className={`h-1 rounded-full ${state === 'next' ? 'bg-surface-muted' : 'bg-accent'} ${
                    state === 'current' ? 'opacity-100' : state === 'done' ? 'opacity-40' : ''
                  }`}
                />
                <p className={`mt-2 text-[13px] ${state === 'current' ? 'font-medium text-text' : 'text-text-muted'}`}>
                  {p.label}
                  {state === 'current' && <span className="ml-1.5 text-xs text-accent">· sekarang</span>}
                </p>
              </li>
            );
          })}
        </ol>
      </Card>

      {showSetup && (
        <Card>
          <CardHeader
            title="Langkah persiapan"
            description={`${setupDone} dari ${setupSteps.length} selesai`}
            actions={<Progress value={(setupDone / setupSteps.length) * 100} className="w-24" />}
          />
          <ul className="divide-y divide-border-subtle border-t border-border">
            {setupSteps.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="group flex items-center gap-3 px-5 py-2.5 hover:bg-surface-muted/60">
                  {s.done ? (
                    <CheckCircle2 className="w-4 h-4 text-success flex-shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-text-subtle flex-shrink-0" />
                  )}
                  <span className={`flex-1 text-sm ${s.done ? 'text-text-muted line-through' : 'text-text'}`}>{s.label}</span>
                  {!s.done && <ArrowRight className="w-4 h-4 text-text-subtle group-hover:text-accent" />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Volunteer"
          value={metrics.totalVolunteers}
          hint={metrics.pendingVolunteers > 0 ? `${metrics.pendingVolunteers} menunggu seleksi` : 'Semua sudah diseleksi'}
          icon={<Users className="w-4 h-4" />}
        />
        <StatCard
          label="Sudah check-in"
          value={`${metrics.checkedInVolunteers}`}
          hint={`${metrics.attendancePercentage}% dari volunteer`}
          icon={<UserCheck className="w-4 h-4" />}
        />
        <StatCard
          label="Kebutuhan terbuka"
          value={metrics.openRequisitionsCount}
          tone={metrics.urgentRequisitionsCount > 0 ? 'danger' : 'neutral'}
          hint={metrics.urgentRequisitionsCount > 0 ? `${metrics.urgentRequisitionsCount} mendesak` : 'Tidak ada yang mendesak'}
          icon={<ClipboardList className="w-4 h-4" />}
        />
        <StatCard
          label="Porsi terlayani"
          value={`${metrics.totalMealsServed.toLocaleString('id-ID')}`}
          hint={`dari ${metrics.totalMealsTarget.toLocaleString('id-ID')} (${metrics.mealPercentage}%)`}
          icon={<UtensilsCrossed className="w-4 h-4" />}
        />
        <StatCard
          label="Fee dibayar"
          value={`${metrics.paidFeesCount}/${metrics.totalFeesCount}`}
          hint={`${metrics.feePercentage}% selesai`}
          icon={<Wallet className="w-4 h-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Kebutuhan antar-divisi"
              description={`${metrics.totalRequisitions} pengajuan`}
              actions={
                <Link href={`${base}/requisitions`} className="text-[13px] font-medium text-accent hover:underline">
                  Lihat semua
                </Link>
              }
            />
            {metrics.totalRequisitions === 0 ? (
              <EmptyState title="Belum ada pengajuan" description="Pengajuan dari setiap divisi akan muncul di sini." />
            ) : (
              <ul className="space-y-2.5 px-5 pb-5">
                {REQ_STATUS_ORDER.filter((s) => requisitionsByStatus[s]).map((s) => (
                  <li key={s} className="grid grid-cols-[120px_1fr_32px] items-center gap-3">
                    <StatusBadge status={s} context="requisition" />
                    <Progress value={(requisitionsByStatus[s] / maxReq) * 100} tone="neutral" />
                    <span className="text-right text-sm tabular-nums">{requisitionsByStatus[s]}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Konsumsi per slot"
              actions={
                <Link href={`${base}/day-of`} className="text-[13px] font-medium text-accent hover:underline">
                  Buka hari H
                </Link>
              }
            />
            {slots.length === 0 ? (
              <EmptyState title="Belum ada slot konsumsi" description="Slot makan dibuat di halaman Hari H." />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Slot</th>
                      <th>Waktu</th>
                      <th className="w-1/3">Terlayani</th>
                      <th className="text-right">Porsi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slots.map((s) => {
                      const pct = s.targetRecipients > 0 ? (s.servedCount / s.targetRecipients) * 100 : 0;
                      return (
                        <tr key={s.id}>
                          <td className="font-medium">{s.label}</td>
                          <td className="text-text-muted whitespace-nowrap">{formatDate(s.startsAt, true)}</td>
                          <td>
                            <Progress value={pct} tone={pct >= 100 ? 'success' : 'accent'} />
                          </td>
                          <td className="text-right tabular-nums whitespace-nowrap">
                            {s.servedCount}/{s.targetRecipients}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Divisi"
              actions={
                <Link href={`${base}/divisions`} className="text-[13px] font-medium text-accent hover:underline">
                  Kelola
                </Link>
              }
            />
            {divisions.length === 0 ? (
              <EmptyState title="Belum ada divisi" description="Mulai dengan menyusun divisi dan kepala divisinya." />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Divisi</th>
                      <th>Kepala divisi</th>
                      <th className="text-right">Panitia</th>
                      <th className="text-right">Volunteer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {divisions.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <span className="font-medium">{d.name}</span>
                          <span className="ml-2 text-xs text-text-subtle">{d.code}</span>
                        </td>
                        <td className="text-text-muted">{d.headName || '—'}</td>
                        <td className="text-right tabular-nums">{d.committee}</td>
                        <td className="text-right tabular-nums">{d.volunteers}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Penampilan berikutnya" />
            {upcomingShows.length === 0 ? (
              <p className="px-5 pb-5 text-[13px] text-text-muted">Tidak ada jadwal penampilan mendatang.</p>
            ) : (
              <ul className="divide-y divide-border-subtle border-t border-border">
                {upcomingShows.map((s) => (
                  <li key={s.id} className="px-5 py-3">
                    <p className="text-sm font-medium">{s.talent.name}</p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {formatDate(s.startsAt)} · {timeRange(s.startsAt, s.endsAt)} · {s.stageName}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Aktivitas terbaru" />
            {auditLogs.length === 0 ? (
              <p className="px-5 pb-5 text-[13px] text-text-muted">Belum ada aktivitas.</p>
            ) : (
              <ul className="space-y-3.5 px-5 pb-5">
                {auditLogs.map((log) => {
                  const subject = auditSubject(log.after);
                  return (
                    <li key={log.id} className="flex gap-3">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-text-subtle" />
                      <div className="min-w-0 text-[13px]">
                        <p className="text-text">
                          <span className="font-medium">{log.actorName || 'Sistem'}</span>{' '}
                          <span className="text-text-muted">{auditActionLabel(log.action)}</span>
                          {subject && <span className="text-text"> {subject}</span>}
                        </p>
                        <p className="text-xs text-text-subtle">{relativeTime(log.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {event.expectedAttendees ? (
            <Card className="px-5 py-4">
              <p className="text-[13px] text-text-muted">Target pengunjung</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{event.expectedAttendees.toLocaleString('id-ID')}</p>
              <Badge tone="neutral" className="mt-2">
                Fase: {PHASES[phaseIndex]?.label}
              </Badge>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
