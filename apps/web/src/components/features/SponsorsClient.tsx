'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, BadgeDollarSign, Trash2, CheckCircle2, Circle, Loader } from 'lucide-react';
import { Actor } from '@eventops/shared';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Progress, MetricGrid, StatCard, apiRequest, formatRupiah, cn } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface DeliverableData {
  id: string;
  title: string;
  status: string;
  deliveredAt: string | null;
}

interface SponsorData {
  id: string;
  companyName: string;
  packageName: string;
  packageValue: number;
  paymentStatus: string;
  amountPaid: number;
  repName: string | null;
  repEmail: string | null;
  deliverables: DeliverableData[];
}

interface SponsorsClientProps {
  initialSponsors: SponsorData[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

const PAYMENT: Record<string, { label: string; tone: 'warning' | 'info' | 'success' }> = {
  UNPAID: { label: 'Belum bayar', tone: 'warning' },
  PARTIAL: { label: 'Bayar sebagian', tone: 'info' },
  PAID: { label: 'Lunas', tone: 'success' },
};

const NEXT_STATUS: Record<string, 'PENDING' | 'IN_PROGRESS' | 'DELIVERED'> = {
  PENDING: 'IN_PROGRESS',
  IN_PROGRESS: 'DELIVERED',
  DELIVERED: 'IN_PROGRESS',
};

export function SponsorsClient({ initialSponsors, actor, orgSlug, eventId }: SponsorsClientProps) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const canManage = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';

  const [sponsorOpen, setSponsorOpen] = useState(false);
  const [form, setForm] = useState({ companyName: '', packageName: 'Gold', packageValue: '', amountPaid: '', repName: '', repEmail: '' });
  const [deliverableFor, setDeliverableFor] = useState<SponsorData | null>(null);
  const [deliverableTitle, setDeliverableTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const sponsors = initialSponsors;
  const totalValue = sponsors.reduce((a, s) => a + s.packageValue, 0);
  const totalPaid = sponsors.reduce((a, s) => a + s.amountPaid, 0);
  const allDeliverables = sponsors.flatMap((s) => s.deliverables);
  const delivered = allDeliverables.filter((d) => d.status === 'DELIVERED').length;

  const submitSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const value = Number(form.packageValue);
    const paid = Number(form.amountPaid || 0);
    if (!form.companyName.trim()) return setError('Nama perusahaan wajib diisi');
    if (!(value > 0)) return setError('Nilai paket harus lebih dari 0');
    if (paid > value) return setError('Jumlah dibayar tidak boleh melebihi nilai paket');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/sponsors?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          companyName: form.companyName.trim(),
          packageName: form.packageName,
          packageValue: value,
          amountPaid: paid,
          paymentStatus: paid === 0 ? 'UNPAID' : paid >= value ? 'PAID' : 'PARTIAL',
          repName: form.repName || undefined,
          repEmail: form.repEmail || undefined,
        }),
      });
      toast.success('Sponsor ditambahkan', form.companyName);
      setSponsorOpen(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverableFor) return;
    setError(null);
    if (!deliverableTitle.trim()) return setError('Judul deliverable wajib diisi');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/sponsors/${deliverableFor.id}/deliverables?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ title: deliverableTitle.trim(), status: 'PENDING' }),
      });
      toast.success('Deliverable ditambahkan');
      setDeliverableFor(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const cycleDeliverable = async (s: SponsorData, d: DeliverableData) => {
    const next = NEXT_STATUS[d.status] || 'IN_PROGRESS';
    setBusy(d.id);
    try {
      await apiRequest(`/api/v1/sponsors/${s.id}/deliverables?${qs}`, {
        method: 'PATCH',
        body: JSON.stringify({ deliverableId: d.id, status: next }),
      });
      router.refresh();
    } catch (err) {
      toast.error('Gagal memperbarui deliverable', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (s: SponsorData) => {
    const ok = await toast.confirm({
      title: `Hapus sponsor ${s.companyName}?`,
      message: 'Semua deliverable sponsor ini ikut terhapus.',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/sponsors/${s.id}?${qs}`, { method: 'DELETE' });
      toast.success('Sponsor dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus sponsor', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sponsor"
        description="Paket kemitraan, pembayaran, dan kewajiban (deliverable) yang harus dipenuhi."
        actions={
          canManage && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setForm({ companyName: '', packageName: 'Gold', packageValue: '', amountPaid: '', repName: '', repEmail: '' });
                setError(null);
                setSponsorOpen(true);
              }}
            >
              Tambah sponsor
            </Button>
          )
        }
      />

      <MetricGrid>
        <StatCard label="Nilai kontrak" value={formatRupiah(totalValue)} hint={`${sponsors.length} sponsor`} />
        <StatCard
          label="Sudah dibayar"
          value={formatRupiah(totalPaid)}
          hint={totalValue > 0 ? `${Math.round((totalPaid / totalValue) * 100)}% dari nilai kontrak` : undefined}
          tone="success"
        />
        <StatCard label="Deliverable selesai" value={`${delivered}/${allDeliverables.length}`} />
      </MetricGrid>

      {sponsors.length === 0 ? (
        <Card>
          <EmptyState icon={<BadgeDollarSign className="w-5 h-5" />} title="Belum ada sponsor" description="Catat sponsor, nilai paket, dan daftar kewajiban yang dijanjikan." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {sponsors.map((s) => {
            const done = s.deliverables.filter((d) => d.status === 'DELIVERED').length;
            return (
              <Card key={s.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold">{s.companyName}</h2>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {s.packageName}
                      {s.repName && ` · ${s.repName}`}
                    </p>
                  </div>
                  <Badge tone={PAYMENT[s.paymentStatus]?.tone}>{PAYMENT[s.paymentStatus]?.label || s.paymentStatus}</Badge>
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-text-muted">Pembayaran</span>
                    <span className="tabular-nums">
                      {formatRupiah(s.amountPaid)} <span className="text-text-muted">/ {formatRupiah(s.packageValue)}</span>
                    </span>
                  </div>
                  <Progress value={s.packageValue ? (s.amountPaid / s.packageValue) * 100 : 0} tone="success" className="mt-1.5" />
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-muted">
                      Deliverable {s.deliverables.length > 0 && `(${done}/${s.deliverables.length})`}
                    </p>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeliverableTitle('');
                          setError(null);
                          setDeliverableFor(s);
                        }}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        Tambah
                      </button>
                    )}
                  </div>
                  {s.deliverables.length === 0 ? (
                    <p className="mt-1.5 text-[13px] text-text-subtle">Belum ada deliverable.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-0.5">
                      {s.deliverables.map((d) => {
                        const Icon = d.status === 'DELIVERED' ? CheckCircle2 : d.status === 'IN_PROGRESS' ? Loader : Circle;
                        return (
                          <li key={d.id}>
                            <button
                              type="button"
                              disabled={!canManage || busy === d.id}
                              onClick={() => cycleDeliverable(s, d)}
                              title={canManage ? 'Klik untuk mengubah status' : undefined}
                              className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[13px] enabled:hover:bg-surface-muted disabled:cursor-default"
                            >
                              <Icon
                                className={cn(
                                  'w-4 h-4 flex-shrink-0',
                                  d.status === 'DELIVERED' ? 'text-success' : d.status === 'IN_PROGRESS' ? 'text-info' : 'text-text-subtle'
                                )}
                              />
                              <span className={cn('flex-1', d.status === 'DELIVERED' && 'text-text-muted line-through')}>{d.title}</span>
                              <span className="text-[11px] text-text-subtle">
                                {d.status === 'DELIVERED' ? 'Selesai' : d.status === 'IN_PROGRESS' ? 'Dikerjakan' : 'Belum'}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {canManage && (
                  <div className="mt-auto flex justify-end pt-3">
                    <Button size="sm" variant="ghost" aria-label={`Hapus ${s.companyName}`} onClick={() => remove(s)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={sponsorOpen}
        onClose={() => setSponsorOpen(false)}
        title="Tambah sponsor"
        footer={
          <>
            <Button onClick={() => setSponsorOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="sponsor-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="sponsor-form" onSubmit={submitSponsor} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama perusahaan" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Paket">
            {(id) => (
              <select id={id} value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} className="input">
                {['Platinum', 'Gold', 'Silver', 'Bronze', 'Media partner', 'In-kind'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Nilai paket (Rp)" required>
            {(id) => (
              <input id={id} type="number" min={0} value={form.packageValue} onChange={(e) => setForm({ ...form, packageValue: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Sudah dibayar (Rp)" hint="Status pembayaran dihitung otomatis.">
            {(id) => (
              <input id={id} type="number" min={0} value={form.amountPaid} onChange={(e) => setForm({ ...form, amountPaid: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Nama perwakilan">
            {(id) => <input id={id} value={form.repName} onChange={(e) => setForm({ ...form, repName: e.target.value })} className="input" />}
          </Field>
          <Field label="Email perwakilan" className="sm:col-span-2">
            {(id) => (
              <input id={id} type="email" value={form.repEmail} onChange={(e) => setForm({ ...form, repEmail: e.target.value })} className="input" />
            )}
          </Field>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={!!deliverableFor}
        onClose={() => setDeliverableFor(null)}
        title="Tambah deliverable"
        description={deliverableFor?.companyName}
        size="sm"
        footer={
          <>
            <Button onClick={() => setDeliverableFor(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="deliverable-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="deliverable-form" onSubmit={submitDeliverable} className="space-y-4" noValidate>
          <Field label="Deliverable" required>
            {(id) => (
              <input
                id={id}
                value={deliverableTitle}
                onChange={(e) => setDeliverableTitle(e.target.value)}
                className="input"
                placeholder="Logo di backdrop panggung utama"
                autoFocus
              />
            )}
          </Field>
          {error && (
            <p className="rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
