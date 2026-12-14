'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Button, Card, CardHeader, MetricGrid, PageHeader, Progress, StatCard, Tabs, apiRequest, cn, formatDate, formatRupiah, formatTime } from '@/components/ui/kit';
import { auditActionLabel, auditSubject } from '@/lib/audit-labels';

interface Summary {
  event: { name: string; venueName: string | null; startsAt: string; endsAt: string; currentPhase: string; expectedAttendees: number | null };
  generatedAt: string;
  team: { divisions: number; committee: number; volunteersTotal: number; volunteersApproved: number };
  volunteerStatus: Record<string, number>;
  attendance: { assignments: number; checkedIn: number; checkedOut: number; crewTotal: number; crewCheckedIn: number };
  perDivision: Array<{ name: string; code: string; volunteers: number; assignments: number; checkedIn: number; tasks: number; tasksDone: number }>;
  consumption: Array<{ label: string; targetRecipients: number; servedCount: number }>;
  requisitions: Record<string, number>;
  tasks: { total: number; done: number };
  incidents: { total: number; open: number; high: number; byCategory: Record<string, number> };
  talents: { total: number; signed: number; shows: number };
  sponsors: { total: number; deliverables: number; delivered: number };
  benefits: { fees: number; feesPaid: number; feeTotal: number; feePaidTotal: number; certificates: number; certificatesDelivered: number };
  budget: { expensePlanned: number; expenseActual: number; incomePlanned: number; incomeActual: number } | null;
}

interface ActivityRow {
  id: string;
  action: string;
  entityType: string;
  after: unknown;
  actorName: string;
  createdAt: string;
}

const EXPORTS: Array<{ key: string; label: string; hint: string }> = [
  { key: 'volunteers', label: 'Data volunteer', hint: 'Kode, kontak, divisi, status pendaftaran' },
  { key: 'attendance', label: 'Kehadiran shift', hint: 'Check-in dan check-out per shift' },
  { key: 'benefits', label: 'Fee & sertifikat', hint: 'Penerima, nominal, status pencairan' },
  { key: 'tasks', label: 'Tugas divisi', hint: 'Penanggung jawab, tenggat, status' },
  { key: 'incidents', label: 'Log insiden', hint: 'Kejadian dan penanganannya' },
  { key: 'budget', label: 'Anggaran', hint: 'Rencana vs realisasi, termasuk vendor & sponsor' },
  { key: 'rundown', label: 'Rundown', hint: 'Susunan acara' },
];

const REQ_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Diajukan',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  IN_PROGRESS: 'Dikerjakan',
  FULFILLED: 'Terpenuhi',
  CLOSED: 'Ditutup',
};
const INC_LABEL: Record<string, string> = { MEDICAL: 'Medis', SECURITY: 'Keamanan', TECHNICAL: 'Teknis', CROWD: 'Kerumunan', LOST_FOUND: 'Barang hilang', OTHER: 'Lainnya' };

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border-subtle py-2 text-[13px] last:border-0">
      <span className="text-text-muted">{label}</span>
      <span className="num font-medium text-text">{value}</span>
    </div>
  );
}

export function ReportClient({
  orgSlug,
  eventId,
  summary: s,
  initialActivity,
  exports,
}: {
  orgSlug: string;
  eventId: string;
  summary: Summary;
  initialActivity: { items: ActivityRow[]; nextCursor: string | null };
  exports: Record<string, boolean>;
}) {
  const [tab, setTab] = useState<'summary' | 'activity' | 'export'>('summary');
  const [activity, setActivity] = useState(initialActivity.items);
  const [cursor, setCursor] = useState(initialActivity.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await apiRequest<{ items: ActivityRow[]; nextCursor: string | null }>(`/api/v1/events/${eventId}/activity?orgSlug=${orgSlug}&cursor=${cursor}`);
      setActivity((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  const reqTotal = Object.values(s.requisitions).reduce((a, b) => a + b, 0);
  const reqDone = (s.requisitions.FULFILLED || 0) + (s.requisitions.CLOSED || 0);
  const servedTotal = s.consumption.reduce((a, c) => a + c.servedCount, 0);
  const targetTotal = s.consumption.reduce((a, c) => a + c.targetRecipients, 0);

  // Group activity per WIB day.
  const days: Array<[string, ActivityRow[]]> = [];
  for (const row of activity) {
    const d = formatDate(row.createdAt);
    const last = days[days.length - 1];
    if (last && last[0] === d) last[1].push(row);
    else days.push([d, [row]]);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laporan"
        description="Rekap akhir event, jejak aktivitas tim, dan ekspor data."
        actions={
          tab === 'summary' ? (
            <Button icon={<Printer className="h-4 w-4" />} onClick={() => window.print()} className="no-print">
              Cetak / simpan PDF
            </Button>
          ) : undefined
        }
      />
      <Tabs
        className="no-print"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'summary', label: 'Ringkasan' },
          { value: 'activity', label: 'Log aktivitas' },
          { value: 'export', label: 'Ekspor data' },
        ]}
      />

      {tab === 'summary' && (
        <div className="space-y-5">
          <div className="hidden print:block">
            <h1 className="text-[20px] font-semibold">{s.event.name}</h1>
            <p className="text-[12px] text-text-muted">
              {formatDate(s.event.startsAt)} – {formatDate(s.event.endsAt)}
              {s.event.venueName ? ` · ${s.event.venueName}` : ''} · dibuat {formatDate(s.generatedAt, true)}
            </p>
          </div>

          <MetricGrid>
            <StatCard label="Volunteer diterima" value={s.team.volunteersApproved} hint={`dari ${s.team.volunteersTotal} pendaftar`} />
            <StatCard
              label="Kehadiran shift"
              value={`${pct(s.attendance.checkedIn, s.attendance.assignments)}%`}
              hint={`${s.attendance.checkedIn} dari ${s.attendance.assignments} penugasan`}
              tone="success"
            />
            <StatCard label="Tugas selesai" value={`${s.tasks.done}/${s.tasks.total}`} hint={s.tasks.total ? `${pct(s.tasks.done, s.tasks.total)}%` : 'Belum ada tugas'} />
            <StatCard
              label="Insiden"
              value={s.incidents.total}
              hint={s.incidents.open ? `${s.incidents.open} belum tertangani` : s.incidents.total ? 'Semua tertangani' : 'Tidak ada'}
              tone={s.incidents.open ? 'danger' : 'neutral'}
            />
          </MetricGrid>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Tim & kehadiran" />
              <div className="px-5 pb-4">
                <Row label="Divisi" value={s.team.divisions} />
                <Row label="Panitia" value={s.team.committee} />
                <Row label="Volunteer diterima" value={s.team.volunteersApproved} />
                <Row label="Volunteer check-out tercatat" value={`${s.attendance.checkedOut}/${s.attendance.checkedIn}`} />
                <Row label="Kru vendor hadir" value={`${s.attendance.crewCheckedIn}/${s.attendance.crewTotal}`} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Keuangan" description={s.budget ? undefined : 'Anda tidak punya akses ke anggaran.'} />
              <div className="px-5 pb-4">
                {s.budget && (
                  <>
                    <Row label="Pengeluaran (realisasi / rencana)" value={`${formatRupiah(s.budget.expenseActual)} / ${formatRupiah(s.budget.expensePlanned)}`} />
                    <Row label="Pemasukan (diterima / rencana)" value={`${formatRupiah(s.budget.incomeActual)} / ${formatRupiah(s.budget.incomePlanned)}`} />
                  </>
                )}
                <Row label="Fee dicairkan" value={`${formatRupiah(s.benefits.feePaidTotal)} / ${formatRupiah(s.benefits.feeTotal)}`} />
                <Row label="Sertifikat diterima" value={`${s.benefits.certificatesDelivered}/${s.benefits.certificates}`} />
              </div>
            </Card>
          </div>

          {s.perDivision.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader title="Per divisi" />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className="border-y border-border bg-surface-muted/60 text-left text-[12px] text-text-muted">
                      <th className="px-5 py-2 font-medium">Divisi</th>
                      <th className="px-3 py-2 text-right font-medium">Volunteer</th>
                      <th className="px-3 py-2 font-medium">Kehadiran</th>
                      <th className="px-5 py-2 font-medium">Tugas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.perDivision.map((d) => (
                      <tr key={d.code} className="border-b border-border-subtle last:border-0">
                        <td className="px-5 py-2.5 font-medium text-text">{d.name}</td>
                        <td className="num px-3 py-2.5 text-right">{d.volunteers}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="w-20"><Progress value={pct(d.checkedIn, d.assignments)} tone="success" /></span>
                            <span className="num text-[12px] text-text-muted">{d.checkedIn}/{d.assignments}</span>
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="w-20"><Progress value={pct(d.tasksDone, d.tasks)} /></span>
                            <span className="num text-[12px] text-text-muted">{d.tasksDone}/{d.tasks}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader title="Konsumsi" description={targetTotal ? `${servedTotal} dari ${targetTotal} porsi (${pct(servedTotal, targetTotal)}%)` : 'Belum ada slot'} />
              <div className="px-5 pb-4">
                {s.consumption.map((c) => (
                  <Row key={c.label} label={c.label} value={`${c.servedCount}/${c.targetRecipients}`} />
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Kebutuhan antar-divisi" description={reqTotal ? `${reqDone} dari ${reqTotal} terpenuhi` : 'Belum ada pengajuan'} />
              <div className="px-5 pb-4">
                {Object.entries(s.requisitions).map(([k, v]) => (
                  <Row key={k} label={REQ_LABEL[k] || k} value={v} />
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Mitra & insiden" />
              <div className="px-5 pb-4">
                <Row label="Talent tanda tangan kontrak" value={`${s.talents.signed}/${s.talents.total}`} />
                <Row label="Penampilan" value={s.talents.shows} />
                <Row label="Deliverable sponsor" value={`${s.sponsors.delivered}/${s.sponsors.deliverables}`} />
                {Object.entries(s.incidents.byCategory).map(([k, v]) => (
                  <Row key={k} label={`Insiden ${INC_LABEL[k] || k}`} value={v} />
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'activity' && (
        <Card className="overflow-hidden">
          {activity.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13px] text-text-subtle">Belum ada aktivitas.</p>
          ) : (
            <>
              {days.map(([day, rows]) => (
                <section key={day}>
                  <h2 className="border-b border-border bg-surface-muted/60 px-5 py-2 text-[12px] font-semibold text-text-muted">{day}</h2>
                  <ul>
                    {rows.map((r) => {
                      const subject = auditSubject(r.after);
                      return (
                        <li key={r.id} className="flex gap-3 border-b border-border-subtle px-5 py-2.5 text-[13px] last:border-0">
                          <span className="num w-11 flex-shrink-0 text-[12px] text-text-subtle">{formatTime(r.createdAt)}</span>
                          <p className="min-w-0 text-text-muted">
                            <span className="font-medium text-text">{r.actorName}</span> {auditActionLabel(r.action)}
                            {subject && <span className="text-text"> · {subject}</span>}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {cursor && (
                <div className="border-t border-border px-5 py-3 text-center">
                  <Button size="sm" loading={loadingMore} onClick={loadMore}>
                    Muat lebih banyak
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {tab === 'export' && (
        <Card className="overflow-hidden">
          <CardHeader title="Ekspor ke CSV" description="File bisa dibuka di Excel atau Google Sheets. Data pribadi ikut terekspor, simpan dengan hati-hati." />
          <ul className="border-t border-border-subtle">
            {EXPORTS.filter((e) => exports[e.key]).map((e) => (
              <li key={e.key} className="flex items-center gap-3 border-b border-border-subtle px-5 py-3 last:border-0">
                <FileSpreadsheet className="h-4 w-4 flex-shrink-0 text-success" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-text">{e.label}</p>
                  <p className="text-[12px] text-text-muted">{e.hint}</p>
                </div>
                <a
                  href={`/api/v1/events/${eventId}/export?type=${e.key}&orgSlug=${orgSlug}`}
                  className={cn('inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[12.5px] font-medium text-text shadow-xs hover:bg-surface-muted')}
                >
                  <Download className="h-3.5 w-3.5" /> Unduh
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
