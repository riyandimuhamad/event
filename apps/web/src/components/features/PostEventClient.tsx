'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Award, Banknote, FileText, Printer, Sparkles, Upload, CheckCircle2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Segmented, StatCard, Tabs, apiRequest, cn, formatDate, formatRupiah } from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';

interface BenefitRow {
  id: string;
  recipientId: string;
  recipientName: string;
  recipientCode: string;
  recipientDivision: string | null;
  attended: boolean;
  kind: string;
  amount: number;
  status: string;
  paidAt: string | null;
  proofFileId: string | null;
  certificateNumber: string | null;
}

interface Props {
  orgSlug: string;
  eventId: string;
  canManage: boolean;
  pendingGeneration: number;
  event: { name: string; organizationName: string; venueName: string | null; startsAt: string; endsAt: string };
  benefits: BenefitRow[];
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function todayInput() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

export function PostEventClient({ orgSlug, eventId, canManage, pendingGeneration, event, benefits }: Props) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;

  const fees = useMemo(() => benefits.filter((b) => b.kind === 'FEE'), [benefits]);
  const certs = useMemo(() => benefits.filter((b) => b.kind === 'CERTIFICATE'), [benefits]);

  const [tab, setTab] = useState<'fee' | 'certificate'>('fee');
  const [feeFilter, setFeeFilter] = useState<'all' | 'UNPAID' | 'PROCESSING' | 'PAID'>('all');
  const [certFilter, setCertFilter] = useState<'all' | 'NOT_PRINTED' | 'PRINTED' | 'DELIVERED'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  // Generate benefits
  const [genOpen, setGenOpen] = useState(false);
  const [feeAmount, setFeeAmount] = useState('250000');
  const [genError, setGenError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  // Pay fee
  const [paying, setPaying] = useState<BenefitRow | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [paidAt, setPaidAt] = useState(todayInput());
  const [payError, setPayError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const matches = (b: BenefitRow) => {
    const q = query.trim().toLowerCase();
    return !q || b.recipientName.toLowerCase().includes(q) || b.recipientCode.toLowerCase().includes(q);
  };
  const visibleFees = fees.filter((b) => (feeFilter === 'all' || b.status === feeFilter) && matches(b));
  const visibleCerts = certs.filter((b) => (certFilter === 'all' || b.status === certFilter) && matches(b));

  const totals = useMemo(() => {
    const sum = (rows: BenefitRow[]) => rows.reduce((a, b) => a + b.amount, 0);
    const paid = fees.filter((f) => f.status === 'PAID');
    return {
      total: sum(fees),
      paid: sum(paid),
      paidCount: paid.length,
      processing: fees.filter((f) => f.status === 'PROCESSING').length,
      printed: certs.filter((c) => c.status !== 'NOT_PRINTED').length,
    };
  }, [fees, certs]);

  const unpaidVisible = visibleFees.filter((f) => f.status === 'UNPAID');
  const allSelected = unpaidVisible.length > 0 && unpaidVisible.every((f) => selected.includes(f.id));

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenError(null);
    const amount = Number(feeAmount || 0);
    if (!Number.isInteger(amount) || amount < 0) return setGenError('Nominal fee harus angka bulat');
    setGenerating(true);
    try {
      const res = await apiRequest<{ recipients: number; created: number }>(`/api/v1/benefits?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ feeAmount: amount }),
      });
      toast.success('Daftar benefit dibuat', `${res.created} baris baru untuk ${res.recipients} volunteer`);
      setGenOpen(false);
      router.refresh();
    } catch (err) {
      setGenError((err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const processFees = async (ids: string[]) => {
    setBusy(ids.length === 1 ? ids[0] : 'bulk');
    try {
      const res = await apiRequest<{ count: number }>(`/api/v1/benefits/process?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ benefitIds: ids }),
      });
      toast.success('Fee masuk proses pencairan', `${res.count} fee`);
      setSelected([]);
      router.refresh();
    } catch (err) {
      toast.error('Gagal memproses fee', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paying) return;
    setPayError(null);
    if (!proof) return setPayError('Bukti transfer wajib diunggah');
    if (proof.size > 5 * 1024 * 1024) return setPayError('Ukuran file maksimal 5 MB');
    setSaving(true);
    try {
      const form = new FormData();
      form.append('proof', proof);
      form.append('paidAt', new Date(`${paidAt}T12:00:00+07:00`).toISOString());
      const res = await fetch(`/api/v1/benefits/${paying.id}/disburse?${qs}`, { method: 'POST', body: form });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error?.message || 'Gagal menyimpan pembayaran');
      toast.success('Fee ditandai lunas', paying.recipientName);
      setPaying(null);
      router.refresh();
    } catch (err) {
      setPayError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const printCertificate = (b: BenefitRow, number: string) => {
    const w = window.open('', '_blank', 'width=1100,height=780');
    if (!w) {
      toast.error('Jendela cetak diblokir', 'Izinkan pop-up untuk situs ini lalu coba lagi.');
      return;
    }
    const period = `${formatDate(event.startsAt)} – ${formatDate(event.endsAt)}`;
    w.document.write(`<!doctype html><html><head><title>Sertifikat ${escapeHtml(b.recipientName)}</title>
<style>
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Georgia, 'Times New Roman', serif; color: #1a1a19; }
.page { width: 297mm; height: 210mm; padding: 18mm; }
.frame { height: 100%; border: 1.5px solid #7a2a2e; padding: 16mm 20mm; display: flex; flex-direction: column; justify-content: space-between; text-align: center; }
.org { font-family: system-ui, sans-serif; font-size: 11pt; letter-spacing: .2em; text-transform: uppercase; color: #6b6b66; }
h1 { font-size: 34pt; font-weight: normal; margin: 6mm 0 2mm; color: #7a2a2e; }
.lead { font-size: 12pt; color: #6b6b66; }
.name { font-size: 30pt; margin: 6mm 0 2mm; }
.role { font-family: system-ui, sans-serif; font-size: 12pt; }
.footer { display: flex; justify-content: space-between; align-items: flex-end; font-family: system-ui, sans-serif; font-size: 10pt; color: #6b6b66; text-align: left; }
.sign { text-align: center; min-width: 60mm; }
.sign .line { border-top: 1px solid #1a1a19; margin-top: 18mm; padding-top: 2mm; color: #1a1a19; }
</style></head><body><div class="page"><div class="frame">
<div><div class="org">${escapeHtml(event.organizationName)}</div><h1>Sertifikat Penghargaan</h1><div class="lead">diberikan kepada</div></div>
<div><div class="name">${escapeHtml(b.recipientName)}</div>
<div class="role">atas partisipasinya sebagai Volunteer${b.recipientDivision ? ` ${escapeHtml(b.recipientDivision)}` : ''}<br/>pada ${escapeHtml(event.name)}${event.venueName ? `, ${escapeHtml(event.venueName)}` : ''}<br/>${escapeHtml(period)}</div></div>
<div class="footer"><div>No. ${escapeHtml(number)}<br/>Kode volunteer ${escapeHtml(b.recipientCode)}</div><div class="sign"><div class="line">Event Manager</div></div></div>
</div></div><script>window.onload=()=>{window.print();}</script></body></html>`);
    w.document.close();
  };

  const updateCertificate = async (b: BenefitRow, status: 'PRINTED' | 'DELIVERED', print = false) => {
    setBusy(b.id);
    try {
      const res = await apiRequest<{ certificateNumber: string | null }>(`/api/v1/benefits/${b.id}?${qs}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (print && res.certificateNumber) printCertificate(b, res.certificateNumber);
      if (status === 'DELIVERED') toast.success('Sertifikat ditandai diterima', b.recipientName);
      router.refresh();
    } catch (err) {
      toast.error('Gagal memperbarui sertifikat', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pasca-event"
        description="Pencairan fee dan sertifikat untuk volunteer yang hadir."
        actions={
          canManage && (
            <Button variant="primary" icon={<Sparkles className="h-4 w-4" />} onClick={() => { setGenError(null); setGenOpen(true); }}>
              Buat daftar benefit
            </Button>
          )
        }
      />

      {canManage && pendingGeneration > 0 && benefits.length > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-info/20 bg-info-subtle px-4 py-3 text-sm text-info sm:flex-row sm:items-center sm:justify-between">
          <span>{pendingGeneration} volunteer yang hadir belum punya fee dan sertifikat.</span>
          <Button size="sm" variant="secondary" onClick={() => setGenOpen(true)}>Tambahkan</Button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total fee" value={formatRupiah(totals.total)} hint={`${fees.length} penerima`} icon={<Banknote className="h-4 w-4" />} />
        <StatCard label="Sudah dibayar" value={formatRupiah(totals.paid)} hint={`${totals.paidCount} fee lunas`} tone="success" />
        <StatCard label="Dalam proses" value={totals.processing} hint="Menunggu bukti transfer" tone={totals.processing ? 'info' : 'neutral'} />
        <StatCard label="Sertifikat dicetak" value={`${totals.printed}/${certs.length}`} icon={<Award className="h-4 w-4" />} />
      </div>

      {benefits.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Award className="h-5 w-5" />}
            title="Belum ada daftar benefit"
            description={
              pendingGeneration > 0
                ? `${pendingGeneration} volunteer sudah tercatat hadir. Buat daftar fee dan sertifikat untuk mereka.`
                : 'Fee dan sertifikat dibuat untuk volunteer yang sudah check-in di Hari H.'
            }
            action={canManage && pendingGeneration > 0 && <Button variant="primary" size="sm" onClick={() => setGenOpen(true)}>Buat daftar benefit</Button>}
          />
        </Card>
      ) : (
        <>
          <Tabs
            value={tab}
            onChange={(v) => { setTab(v); setSelected([]); }}
            items={[
              { value: 'fee', label: 'Fee', count: fees.length, icon: <Banknote className="h-4 w-4" /> },
              { value: 'certificate', label: 'Sertifikat', count: certs.length, icon: <Award className="h-4 w-4" /> },
            ]}
          />

          <Card className="overflow-hidden p-0">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-3 md:flex-row md:items-center md:justify-between">
              {tab === 'fee' ? (
                <Segmented
                  value={feeFilter}
                  onChange={(v) => { setFeeFilter(v); setSelected([]); }}
                  items={[
                    { value: 'all', label: 'Semua' },
                    { value: 'UNPAID', label: 'Belum dibayar' },
                    { value: 'PROCESSING', label: 'Diproses' },
                    { value: 'PAID', label: 'Lunas' },
                  ]}
                />
              ) : (
                <Segmented
                  value={certFilter}
                  onChange={setCertFilter}
                  items={[
                    { value: 'all', label: 'Semua' },
                    { value: 'NOT_PRINTED', label: 'Belum dicetak' },
                    { value: 'PRINTED', label: 'Dicetak' },
                    { value: 'DELIVERED', label: 'Diterima' },
                  ]}
                />
              )}
              <SearchInput value={query} onChange={setQuery} placeholder="Cari nama atau kode" className="md:w-64" />
            </div>

            {tab === 'fee' && canManage && selected.length > 0 && (
              <div className="flex items-center justify-between gap-3 border-b border-border bg-accent-subtle px-5 py-2.5 text-sm">
                <span className="text-text">{selected.length} fee dipilih</span>
                <Button size="sm" variant="primary" loading={busy === 'bulk'} onClick={() => processFees(selected)}>
                  Proses pencairan
                </Button>
              </div>
            )}

            <div className="overflow-x-auto">
              {tab === 'fee' ? (
                visibleFees.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-text-muted">Tidak ada fee di daftar ini.</div>
                ) : (
                  <table className="table-base">
                    <thead>
                      <tr>
                        {canManage && (
                          <th className="w-10">
                            <input
                              type="checkbox"
                              aria-label="Pilih semua fee belum dibayar"
                              className="h-4 w-4 accent-[rgb(var(--accent))]"
                              disabled={unpaidVisible.length === 0}
                              checked={allSelected}
                              onChange={(e) => setSelected(e.target.checked ? unpaidVisible.map((f) => f.id) : [])}
                            />
                          </th>
                        )}
                        <th>Penerima</th>
                        <th className="text-right">Nominal</th>
                        <th>Status</th>
                        <th>Dibayar</th>
                        <th className="text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleFees.map((f) => (
                        <tr key={f.id}>
                          {canManage && (
                            <td>
                              <input
                                type="checkbox"
                                aria-label={`Pilih ${f.recipientName}`}
                                className="h-4 w-4 accent-[rgb(var(--accent))]"
                                disabled={f.status !== 'UNPAID'}
                                checked={selected.includes(f.id)}
                                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, f.id] : s.filter((x) => x !== f.id)))}
                              />
                            </td>
                          )}
                          <td>
                            <div className="font-medium text-text">{f.recipientName}</div>
                            <div className="text-xs text-text-muted">{f.recipientCode}{f.recipientDivision && ` · ${f.recipientDivision}`}</div>
                          </td>
                          <td className="text-right tabular-nums">{formatRupiah(f.amount)}</td>
                          <td><StatusBadge context="benefit" status={f.status} /></td>
                          <td className="text-text-muted">{f.paidAt ? formatDate(f.paidAt) : '—'}</td>
                          <td className="text-right">
                            {f.status === 'PAID' && f.proofFileId ? (
                              <a href={`/api/v1/files/${f.proofFileId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
                                <FileText className="h-3.5 w-3.5" /> Bukti
                              </a>
                            ) : canManage && f.status === 'UNPAID' ? (
                              <Button size="sm" loading={busy === f.id} onClick={() => processFees([f.id])}>Proses</Button>
                            ) : canManage && f.status === 'PROCESSING' ? (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => { setPaying(f); setProof(null); setPaidAt(todayInput()); setPayError(null); }}
                              >
                                Tandai lunas
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : visibleCerts.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-text-muted">Tidak ada sertifikat di daftar ini.</div>
              ) : (
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Penerima</th>
                      <th>Nomor sertifikat</th>
                      <th>Status</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCerts.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="font-medium text-text">{c.recipientName}</div>
                          <div className="text-xs text-text-muted">{c.recipientCode}{c.recipientDivision && ` · ${c.recipientDivision}`}</div>
                        </td>
                        <td className="font-mono text-[13px] text-text-muted">{c.certificateNumber || '—'}</td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge context="certificate" status={c.status} />
                            {!c.attended && <Badge tone="warning">Belum hadir</Badge>}
                          </div>
                        </td>
                        <td className="text-right">
                          {canManage && (
                            <div className="inline-flex gap-2">
                              {c.status === 'NOT_PRINTED' ? (
                                <Button
                                  size="sm"
                                  icon={<Printer className="h-3.5 w-3.5" />}
                                  loading={busy === c.id}
                                  disabled={!c.attended}
                                  title={c.attended ? undefined : 'Volunteer belum tercatat hadir'}
                                  onClick={() => updateCertificate(c, 'PRINTED', true)}
                                >
                                  Cetak
                                </Button>
                              ) : (
                                <Button size="sm" variant="ghost" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => printCertificate(c, c.certificateNumber || '')}>
                                  Cetak ulang
                                </Button>
                              )}
                              {c.status === 'PRINTED' && (
                                <Button size="sm" icon={<CheckCircle2 className="h-3.5 w-3.5" />} loading={busy === c.id} onClick={() => updateCertificate(c, 'DELIVERED')}>
                                  Diterima
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </>
      )}

      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Buat daftar benefit"
        description="Fee dan sertifikat dibuat untuk setiap volunteer yang sudah check-in. Volunteer yang sudah punya tidak akan digandakan."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>Batal</Button>
            <Button type="submit" variant="primary" form="gen-form" loading={generating} disabled={pendingGeneration === 0}>Buat</Button>
          </>
        }
      >
        <form id="gen-form" onSubmit={generate} className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-sm">
            <span className="font-semibold text-text">{pendingGeneration}</span>{' '}
            <span className="text-text-muted">volunteer hadir belum punya benefit</span>
          </div>
          <Field label="Fee per volunteer (Rp)" hint="Isi 0 jika hanya sertifikat.">
            {(id) => <input id={id} type="number" min={0} step={1000} className="input" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />}
          </Field>
          {genError && <p className="text-sm text-danger">{genError}</p>}
        </form>
      </Modal>

      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title="Tandai fee lunas"
        description={paying ? `${paying.recipientName} · ${formatRupiah(paying.amount)}` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPaying(null)}>Batal</Button>
            <Button type="submit" variant="primary" form="pay-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        <form id="pay-form" onSubmit={submitPayment} className="space-y-4">
          <Field label="Bukti transfer" required hint="PDF, JPG, atau PNG. Maksimal 5 MB.">
            {(id) => (
              <label
                htmlFor={id}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-3 text-sm transition-colors hover:bg-surface-muted',
                  proof ? 'border-accent/40' : 'border-border'
                )}
              >
                <Upload className="h-4 w-4 text-text-muted" />
                <span className={cn('truncate', proof ? 'text-text' : 'text-text-muted')}>{proof ? proof.name : 'Pilih file'}</span>
                <input id={id} type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => setProof(e.target.files?.[0] || null)} />
              </label>
            )}
          </Field>
          <Field label="Tanggal bayar" required>
            {(id) => <input id={id} type="date" className="input" max={todayInput()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />}
          </Field>
          {payError && <p className="text-sm text-danger">{payError}</p>}
        </form>
      </Modal>
    </div>
  );
}
