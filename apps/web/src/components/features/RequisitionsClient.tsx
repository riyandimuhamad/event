'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, ClipboardList, ArrowRight, Trash2, CalendarClock, AlertTriangle } from 'lucide-react';
import { Actor, RequisitionStateMachine, RequisitionStatus } from '@eventops/shared';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SearchInput,
  MetricGrid, StatCard,
  Tabs,
  Badge,
  apiRequest,
  formatDate,
  cn,
} from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { CommentThread } from './comment-thread';

interface DivisionRef {
  id: string;
  name: string;
  code: string;
}

export interface RequisitionData {
  id: string;
  code: string;
  title: string;
  description: string | null;
  fromDivisionId: string;
  toDivisionId: string;
  priority: string;
  status: string;
  neededBy: string | null;
  requestedBy: string;
  createdAt?: string;
  fromDivision: DivisionRef;
  toDivision: DivisionRef;
  requester: { fullName: string; email: string | null };
  items: Array<{ id: string; name: string; quantity: number; unit: string }>;
  events: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorId: string;
    actorName?: string | null;
    reason: string | null;
    createdAt: string;
  }>;
}

interface RequisitionsClientProps {
  initialRequisitions: RequisitionData[];
  divisions: DivisionRef[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

const PRIORITIES = [
  { value: 'LOW', label: 'Rendah' },
  { value: 'MEDIUM', label: 'Sedang' },
  { value: 'HIGH', label: 'Tinggi' },
  { value: 'URGENT', label: 'Mendesak' },
];

const ACTION_LABEL: Partial<Record<RequisitionStatus, string>> = {
  SUBMITTED: 'Ajukan',
  APPROVED: 'Setujui',
  REJECTED: 'Tolak',
  IN_PROGRESS: 'Mulai kerjakan',
  FULFILLED: 'Tandai terpenuhi',
  CLOSED: 'Tutup',
  DRAFT: 'Kembalikan ke draft',
};

const OPEN_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'IN_PROGRESS'];

type ItemRow = { name: string; quantity: string; unit: string };

function isOverdue(r: RequisitionData) {
  return !!r.neededBy && new Date(r.neededBy) < new Date() && OPEN_STATUSES.includes(r.status);
}

export function RequisitionsClient({ initialRequisitions, divisions, actor, orgSlug, eventId }: RequisitionsClientProps) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const isManager = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';
  const hasDivision = !!actor.divisionId;
  const canCreate = isManager || actor.eventRole === 'DIVISION_HEAD' || actor.eventRole === 'COMMITTEE';

  const [tab, setTab] = useState<'all' | 'incoming' | 'outgoing'>(hasDivision ? 'incoming' : 'all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const searchParams = useSearchParams();
  const [detailId, setDetailId] = useState<string | null>(searchParams.get('open'));

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    fromDivisionId: '',
    toDivisionId: '',
    priority: 'MEDIUM',
    neededBy: '',
  });
  const [items, setItems] = useState<ItemRow[]>([{ name: '', quantity: '1', unit: 'unit' }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<false | 'draft' | 'submit'>(false);

  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [transitioning, setTransitioning] = useState<string | null>(null);

  const requisitions = initialRequisitions;
  const detail = requisitions.find((r) => r.id === detailId) || null;

  const stats = useMemo(
    () => ({
      total: requisitions.length,
      waiting: requisitions.filter((r) => r.status === 'SUBMITTED').length,
      working: requisitions.filter((r) => r.status === 'APPROVED' || r.status === 'IN_PROGRESS').length,
      overdue: requisitions.filter(isOverdue).length,
    }),
    [requisitions]
  );

  const tabbed = useMemo(() => {
    if (tab === 'incoming') return requisitions.filter((r) => r.toDivisionId === actor.divisionId);
    if (tab === 'outgoing') return requisitions.filter((r) => r.fromDivisionId === actor.divisionId);
    return requisitions;
  }, [requisitions, tab, actor.divisionId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tabbed.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [tabbed, search, statusFilter, priorityFilter]);

  /** Mirrors the server-side state machine so users only see actions they can actually take. */
  const availableActions = (r: RequisitionData): RequisitionStatus[] => {
    const current = r.status as RequisitionStatus;
    const targets: RequisitionStatus[] = ['SUBMITTED', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'FULFILLED', 'CLOSED', 'DRAFT'];
    return targets.filter(
      (to) =>
        RequisitionStateMachine.canTransition(current, to, {
          actorId: actor.userId,
          actorDivisionId: actor.divisionId,
          isActorDivisionHead: actor.eventRole === 'DIVISION_HEAD',
          isEventManagerOrOwner: isManager,
          requestedBy: r.requestedBy,
          fromDivisionId: r.fromDivisionId,
          toDivisionId: r.toDivisionId,
          reason: to === 'REJECTED' ? 'x'.repeat(10) : undefined,
        }).valid
    );
  };

  const transition = async (r: RequisitionData, to: RequisitionStatus, reason?: string) => {
    setTransitioning(to);
    try {
      await apiRequest(`/api/v1/requisitions/${r.id}/transitions?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ to, reason }),
      });
      toast.success(`${r.code}: ${ACTION_LABEL[to]?.toLowerCase()} berhasil`);
      setRejecting(false);
      setRejectReason('');
      router.refresh();
    } catch (err) {
      toast.error('Gagal mengubah status', (err as Error).message);
    } finally {
      setTransitioning(null);
    }
  };

  const openCreate = () => {
    const from = actor.divisionId || divisions[0]?.id || '';
    setForm({
      title: '',
      description: '',
      fromDivisionId: from,
      toDivisionId: divisions.find((d) => d.id !== from)?.id || '',
      priority: 'MEDIUM',
      neededBy: '',
    });
    setItems([{ name: '', quantity: '1', unit: 'unit' }]);
    setFormError(null);
    setCreateOpen(true);
  };

  const submitCreate = async (submitNow: boolean) => {
    setFormError(null);
    const cleanItems = items
      .filter((i) => i.name.trim())
      .map((i) => ({ name: i.name.trim(), quantity: Number(i.quantity), unit: i.unit.trim() || 'unit' }));
    if (form.title.trim().length < 3) return setFormError('Judul minimal 3 karakter');
    if (!form.toDivisionId) return setFormError('Pilih divisi tujuan');
    if (form.fromDivisionId === form.toDivisionId) return setFormError('Divisi pembuat dan tujuan tidak boleh sama');
    if (cleanItems.length === 0) return setFormError('Tambahkan minimal satu barang');
    if (cleanItems.some((i) => !(i.quantity > 0))) return setFormError('Jumlah barang harus lebih dari 0');

    setSaving(submitNow ? 'submit' : 'draft');
    try {
      await apiRequest(`/api/v1/requisitions?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          fromDivisionId: form.fromDivisionId,
          toDivisionId: form.toDivisionId,
          priority: form.priority,
          neededBy: form.neededBy ? new Date(form.neededBy).toISOString() : undefined,
          items: cleanItems,
          submitImmediately: submitNow,
        }),
      });
      toast.success(submitNow ? 'Kebutuhan diajukan' : 'Draft disimpan', form.title);
      setCreateOpen(false);
      setTab(hasDivision ? 'outgoing' : 'all');
      router.refresh();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const fromOptions = isManager ? divisions : divisions.filter((d) => d.id === actor.divisionId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kebutuhan antar-divisi"
        description="Divisi mengajukan barang atau bantuan ke divisi lain. Kepala divisi tujuan menyetujui atau menolak."
        actions={
          canCreate &&
          divisions.length > 1 && (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Ajukan kebutuhan
            </Button>
          )
        }
      />

      <MetricGrid>
        <StatCard label="Total pengajuan" value={stats.total} />
        <StatCard label="Menunggu persetujuan" value={stats.waiting} tone={stats.waiting > 0 ? 'warning' : 'neutral'} />
        <StatCard label="Sedang dikerjakan" value={stats.working} tone="info" />
        <StatCard label="Lewat tenggat" value={stats.overdue} tone={stats.overdue > 0 ? 'danger' : 'neutral'} />
      </MetricGrid>

      {hasDivision && (
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'incoming', label: 'Masuk ke divisi saya', count: requisitions.filter((r) => r.toDivisionId === actor.divisionId).length },
            { value: 'outgoing', label: 'Diajukan divisi saya', count: requisitions.filter((r) => r.fromDivisionId === actor.divisionId).length },
            { value: 'all', label: 'Semua', count: requisitions.length },
          ]}
        />
      )}

      <Card className="overflow-hidden">
        <div className="grid gap-2 border-b border-border p-3 sm:grid-cols-[1fr_180px_160px]">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari kode, judul, atau barang" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input" aria-label="Filter status">
            <option value="all">Semua status</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Diajukan</option>
            <option value="APPROVED">Disetujui</option>
            <option value="IN_PROGRESS">Dikerjakan</option>
            <option value="FULFILLED">Terpenuhi</option>
            <option value="CLOSED">Ditutup</option>
            <option value="REJECTED">Ditolak</option>
          </select>
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="input" aria-label="Filter prioritas">
            <option value="all">Semua prioritas</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-5 h-5" />}
            title={requisitions.length === 0 ? 'Belum ada pengajuan' : 'Tidak ada yang cocok'}
            description={
              divisions.length < 2
                ? 'Butuh minimal dua divisi agar bisa saling mengajukan kebutuhan.'
                : requisitions.length === 0
                ? 'Ajukan kebutuhan pertama, misalnya genset ke divisi Logistik.'
                : 'Coba ubah tab, kata kunci, atau filter.'
            }
          />
        ) : (
          <ul className="divide-y divide-border-subtle">
            {filtered.map((r) => {
              const overdue = isOverdue(r);
              const actionable = availableActions(r).filter((a) => a !== 'DRAFT').length > 0 && OPEN_STATUSES.concat('FULFILLED').includes(r.status);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailId(r.id);
                      setRejecting(false);
                      setRejectReason('');
                    }}
                    className="flex w-full flex-col gap-2 px-4 py-3.5 text-left hover:bg-surface-muted/60 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-text-muted">{r.code}</span>
                        <span className="font-medium text-text">{r.title}</span>
                        {actionable && <span className="h-1.5 w-1.5 rounded-full bg-accent" title="Perlu tindakan Anda" />}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                        <span className="inline-flex items-center gap-1">
                          {r.fromDivision.name}
                          <ArrowRight className="w-3 h-3" />
                          {r.toDivision.name}
                        </span>
                        <span>
                          {r.items.length} barang · {r.requester.fullName}
                        </span>
                        {r.neededBy && (
                          <span className={cn('inline-flex items-center gap-1', overdue && 'text-danger font-medium')}>
                            <CalendarClock className="w-3 h-3" />
                            {overdue ? 'Terlambat · ' : ''}
                            {formatDate(r.neededBy)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {(r.priority === 'HIGH' || r.priority === 'URGENT') && <StatusBadge status={r.priority} context="priority" />}
                      <StatusBadge status={r.status} context="requisition" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Detail */}
      <Modal
        open={!!detail}
        onClose={() => setDetailId(null)}
        title={detail ? `${detail.code} · ${detail.title}` : ''}
        size="lg"
        footer={
          detail &&
          (() => {
            const actions = availableActions(detail);
            if (actions.length === 0) return <Button onClick={() => setDetailId(null)}>Tutup</Button>;
            if (rejecting) {
              return (
                <>
                  <Button onClick={() => setRejecting(false)}>Batal</Button>
                  <Button
                    variant="primary"
                    className="!bg-danger"
                    loading={transitioning === 'REJECTED'}
                    disabled={rejectReason.trim().length < 10}
                    onClick={() => transition(detail, 'REJECTED', rejectReason.trim())}
                  >
                    Tolak kebutuhan
                  </Button>
                </>
              );
            }
            const secondary = actions.filter((a) => a === 'DRAFT' || a === 'REJECTED');
            const primary = actions.filter((a) => a !== 'DRAFT' && a !== 'REJECTED');
            return (
              <div className="flex w-full flex-wrap items-center justify-end gap-2">
                {secondary.map((a) => (
                  <Button
                    key={a}
                    variant={a === 'REJECTED' ? 'danger' : 'ghost'}
                    loading={transitioning === a}
                    onClick={() => (a === 'REJECTED' ? setRejecting(true) : transition(detail, a))}
                  >
                    {ACTION_LABEL[a]}
                  </Button>
                ))}
                {primary.map((a) => (
                  <Button key={a} variant="primary" loading={transitioning === a} onClick={() => transition(detail, a)}>
                    {ACTION_LABEL[a]}
                  </Button>
                ))}
              </div>
            );
          })()
        }
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detail.status} context="requisition" />
              <StatusBadge status={detail.priority} context="priority" />
              {isOverdue(detail) && (
                <Badge tone="danger" icon={<AlertTriangle className="w-3 h-3" />}>
                  Lewat tenggat
                </Badge>
              )}
            </div>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-muted">Dari</dt>
                <dd className="mt-0.5 font-medium">{detail.fromDivision.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Ke</dt>
                <dd className="mt-0.5 font-medium">{detail.toDivision.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Pemohon</dt>
                <dd className="mt-0.5">{detail.requester.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Dibutuhkan sebelum</dt>
                <dd className="mt-0.5">{detail.neededBy ? formatDate(detail.neededBy, true) : '—'}</dd>
              </div>
            </dl>

            {detail.description && <p className="text-sm text-text-muted whitespace-pre-line">{detail.description}</p>}

            <div className="overflow-hidden rounded-lg border border-border">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Barang</th>
                    <th className="text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td className="text-right tabular-nums whitespace-nowrap">
                        {i.quantity.toLocaleString('id-ID')} {i.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rejecting && (
              <Field label="Alasan penolakan" required hint="Minimal 10 karakter. Pemohon akan melihat alasan ini.">
                {(id) => (
                  <textarea
                    id={id}
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="input"
                    autoFocus
                  />
                )}
              </Field>
            )}

            <div>
              <h3 className="text-[13px] font-medium text-text">Riwayat</h3>
              <ol className="mt-3 space-y-3 border-l border-border pl-4">
                {detail.events.map((e) => (
                  <li key={e.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border-2 border-surface bg-text-subtle" />
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <StatusBadge status={e.toStatus} context="requisition" />
                      <span className="text-text">{e.actorName || 'Pengguna'}</span>
                      <span className="text-xs text-text-subtle">{formatDate(e.createdAt, true)}</span>
                    </div>
                    {e.reason && <p className="mt-1 text-[13px] text-text-muted">{e.reason}</p>}
                  </li>
                ))}
              </ol>
            </div>

            <div className="border-t border-border-subtle pt-4">
              <CommentThread endpoint={`/api/v1/requisitions/${detail.id}/comments?${qs}`} currentUserId={actor.userId} />
            </div>
          </div>
        )}
      </Modal>

      {/* Create */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Ajukan kebutuhan"
        size="lg"
        footer={
          <>
            <Button onClick={() => setCreateOpen(false)} className="mr-auto">
              Batal
            </Button>
            <Button loading={saving === 'draft'} disabled={!!saving} onClick={() => submitCreate(false)}>
              Simpan draft
            </Button>
            <Button variant="primary" loading={saving === 'submit'} disabled={!!saving} onClick={() => submitCreate(true)}>
              Ajukan sekarang
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Judul" required className="sm:col-span-2">
            {(id) => (
              <input
                id={id}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="input"
                placeholder="Genset cadangan untuk area F&B"
                autoFocus
              />
            )}
          </Field>
          <Field label="Dari divisi" required>
            {(id) => (
              <select
                id={id}
                value={form.fromDivisionId}
                onChange={(e) => setForm({ ...form, fromDivisionId: e.target.value })}
                className="input"
                disabled={fromOptions.length <= 1}
              >
                {fromOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Ke divisi" required>
            {(id) => (
              <select id={id} value={form.toDivisionId} onChange={(e) => setForm({ ...form, toDivisionId: e.target.value })} className="input">
                <option value="">Pilih divisi</option>
                {divisions
                  .filter((d) => d.id !== form.fromDivisionId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Field label="Prioritas">
            {(id) => (
              <select id={id} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="input">
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Dibutuhkan sebelum">
            {(id) => (
              <input
                id={id}
                type="datetime-local"
                value={form.neededBy}
                onChange={(e) => setForm({ ...form, neededBy: e.target.value })}
                className="input"
              />
            )}
          </Field>
          <Field label="Keterangan" className="sm:col-span-2">
            {(id) => (
              <textarea
                id={id}
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input"
                placeholder="Lokasi, spesifikasi, atau catatan lain"
              />
            )}
          </Field>

          <div className="sm:col-span-2">
            <p className="label">
              Barang<span className="text-danger ml-0.5">*</span>
            </p>
            <div className="space-y-2">
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_80px_90px_36px] gap-2">
                  <input
                    aria-label={`Nama barang ${idx + 1}`}
                    value={it.name}
                    onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    className="input"
                    placeholder="Nama barang"
                  />
                  <input
                    aria-label={`Jumlah barang ${idx + 1}`}
                    type="number"
                    min={1}
                    value={it.quantity}
                    onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))}
                    className="input"
                  />
                  <input
                    aria-label={`Satuan barang ${idx + 1}`}
                    value={it.unit}
                    onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))}
                    className="input"
                  />
                  <Button
                    variant="ghost"
                    aria-label="Hapus baris"
                    disabled={items.length === 1}
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="h-10 px-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon={<Plus className="w-3.5 h-3.5" />}
              className="mt-2 !px-1.5 text-accent hover:text-accent"
              onClick={() => setItems([...items, { name: '', quantity: '1', unit: 'unit' }])}
            >
              Tambah barang
            </Button>
          </div>

          {formError && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {formError}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
