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
  ShieldAlert,
  ListTodo,
} from 'lucide-react';
import { prisma } from '@eventops/db';
import { getCurrentActor } from '@/lib/auth/session';
import { EventService } from '@/server/services/event.service';
import { Badge, Card, CardHeader, PageHeader, Progress, MetricGrid, StatCard, EmptyState } from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { formatDate } from '@/lib/format';
import { VolunteerHome } from '@/components/features/VolunteerHome';
import { BarChart, DonutChart } from '@/components/ui/charts';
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

  const [statusGroups, assignments, openIncidents, overdueTasks, nextAgenda] = await Promise.all([
    prisma.volunteer.groupBy({ by: ['registrationStatus'], where: { eventId: event.id, deletedAt: null }, _count: { _all: true } }),
    prisma.volunteerShift.findMany({
      where: { shift: { eventId: event.id }, volunteer: { deletedAt: null }, status: { not: 'CANCELLED' } },
      select: { checkedInAt: true, shift: { select: { divisionId: true } } },
    }),
    prisma.incident.count({ where: { eventId: event.id, status: 'OPEN' } }),
    prisma.task.count({ where: { eventId: event.id, status: { not: 'DONE' }, dueAt: { lt: new Date() } } }),
    prisma.rundownItem.findFirst({ where: { eventId: event.id, status: { in: ['PLANNED', 'RUNNING'] }, endsAt: { gt: new Date() } }, orderBy: { startsAt: 'asc' } }),
  ]);
  const countStatus = (st: string) => statusGroups.find((g) => g.registrationStatus === st)?._count._all || 0;
  const volunteerSlices = [
    { label: 'Diterima', value: countStatus('APPROVED'), color: 'rgb(var(--accent))' },
    { label: 'Menunggu', value: countStatus('PENDING'), color: 'rgb(56 189 248)' },
    { label: 'Ditolak/mundur', value: countStatus('REJECTED') + countStatus('WITHDRAWN'), color: 'rgb(var(--border-strong))' },
  ];
  const attendanceBars = divisions.map((d: { id: string; name: string; code: string }) => {
    const rows = assignments.filter((a) => a.shift.divisionId === d.id);
    return { label: d.code || d.name, value: rows.filter((a) => a.checkedInAt).length, total: rows.length };
  });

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
                  {state === 'current' && <span className="ml-1.5 hidden text-xs text-accent sm:inline">· sekarang</span>}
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

      <MetricGrid>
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
        />
        <StatCard
          label="Fee dibayar"
          value={metrics.totalFeesCount > 0 ? `${metrics.paidFeesCount}/${metrics.totalFeesCount}` : '—'}
          hint={metrics.totalFeesCount > 0 ? `${metrics.feePercentage}% selesai` : 'Dibuat di Pasca-event'}
        />
      </MetricGrid>

      {(metrics.totalVolunteers > 0 || assignments.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader title="Status volunteer" description="Komposisi pendaftar saat ini" />
            <div className="px-5 pb-6 pt-2">
              <DonutChart data={volunteerSlices} centerLabel="pendaftar" />
            </div>
          </Card>
          <Card className="lg:col-span-3">
            <CardHeader
              title="Kehadiran per divisi"
              description="Check-in dibanding penugasan shift. Arahkan kursor ke batang untuk angka."
              actions={
                <Link href={`${base}/day-of`} className="text-[13px] font-medium text-accent hover:underline">
                  Buka Hari H
                </Link>
              }
            />
            <div className="px-5 pb-5 pt-3 sm:px-6">
              {attendanceBars.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-text-subtle">Belum ada divisi.</p>
              ) : (
                <BarChart data={attendanceBars} height={220} />
              )}
              <div className="mt-4 flex items-center gap-4 text-[12px] text-text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent" />Sudah check-in</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-surface-sunken ring-1 ring-border" />Ditugaskan</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {(openIncidents > 0 || overdueTasks > 0 || nextAgenda) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {nextAgenda && (
            <Link href={`${base}/rundown`} className="card group flex items-center gap-3 px-4 py-3.5 hover:shadow-lg">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-info-subtle text-info"><CalendarDays className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-text-muted">{nextAgenda.status === 'RUNNING' ? 'Sedang berlangsung' : 'Agenda berikutnya'}</span>
                <span className="block truncate text-[13.5px] font-medium text-text">
                  {timeRange(nextAgenda.startsAt, nextAgenda.endsAt)} · {nextAgenda.title}
                </span>
              </span>
            </Link>
          )}
          {openIncidents > 0 && (
            <Link href={`${base}/incidents`} className="card group flex items-center gap-3 px-4 py-3.5 hover:shadow-lg">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-danger-subtle text-danger"><ShieldAlert className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-text-muted">Insiden</span>
                <span className="block text-[13.5px] font-medium text-text">{openIncidents} belum tertangani</span>
              </span>
            </Link>
          )}
          {overdueTasks > 0 && (
            <Link href={`${base}/tasks`} className="card group flex items-center gap-3 px-4 py-3.5 hover:shadow-lg">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning"><ListTodo className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] text-text-muted">Tugas</span>
                <span className="block text-[13.5px] font-medium text-text">{overdueTasks} lewat tenggat</span>
              </span>
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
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
