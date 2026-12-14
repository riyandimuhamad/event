'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Link2, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  MetricGrid,
  Modal,
  PageHeader,
  Progress,
  Segmented,
  StatCard,
  apiRequest,
  buttonClass,
  cn,
  formatRupiah,
} from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

type BudgetType = 'EXPENSE' | 'INCOME';

interface Item {
  id: string;
  type: BudgetType;
  category: string;
  description: string;
  plannedAmount: number;
  actualAmount: number;
  notes: string | null;
  divisionId: string | null;
  division: { id: string; name: string } | null;
}

interface Linked {
  id: string;
  source: 'VENDOR_ORDER' | 'TALENT_FEE' | 'SPONSOR';
  type: BudgetType;
  label: string;
  division: string | null;
  planned: number;
  actual: number;
  status: string;
}

interface Overview {
  items: Item[];
  linked: Linked[];
  totals: { expensePlanned: number; expenseActual: number; incomePlanned: number; incomeActual: number };
}

const SOURCE_LABEL: Record<Linked['source'], string> = { VENDOR_ORDER: 'Pesanan vendor', TALENT_FEE: 'Kontrak talent', SPONSOR: 'Sponsor' };
const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  CONFIRMED: 'Dikonfirmasi',
  DELIVERED: 'Terkirim',
  PAID: 'Lunas',
  SIGNED: 'Kontrak ditandatangani',
  UNPAID: 'Belum bayar',
  PARTIAL: 'Sebagian',
};
const CATEGORY_SUGGESTIONS = ['Venue', 'Produksi', 'Sound & lighting', 'Konsumsi', 'Transportasi', 'Perizinan', 'Promosi', 'Keamanan', 'Tiket', 'Merchandise', 'Lain-lain'];

const emptyForm = { type: 'EXPENSE' as BudgetType, category: '', description: '', plannedAmount: '', actualAmount: '', divisionId: '', notes: '' };

function digits(v: string) {
  return Number(v.replace(/[^0-9]/g, '') || 0);
}

export function BudgetClient({ orgSlug, eventId, initial, divisions, canWrite }: { orgSlug: string; eventId: string; initial: Overview; divisions: Array<{ id: string; name: string }>; canWrite: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<BudgetType>('EXPENSE');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const reload = async () => setData(await apiRequest<Overview>(`/api/v1/budget?${qs}`));

  const t = data.totals;
  const balancePlanned = t.incomePlanned - t.expensePlanned;
  const balanceActual = t.incomeActual - t.expenseActual;
  const empty = data.items.length === 0 && data.linked.length === 0;

  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const i of data.items.filter((x) => x.type === tab)) map.set(i.category, [...(map.get(i.category) || []), i]);
    return Array.from(map.entries());
  }, [data.items, tab]);
  const linked = data.linked.filter((l) => l.type === tab);

  const openCreate = (type: BudgetType = tab) => {
    setForm({ ...emptyForm, type });
    setEditing(null);
    setOpen(true);
  };
  const openEdit = (i: Item) => {
    setForm({
      type: i.type,
      category: i.category,
      description: i.description,
      plannedAmount: String(i.plannedAmount),
      actualAmount: String(i.actualAmount),
      divisionId: i.divisionId || '',
      notes: i.notes || '',
    });
    setEditing(i);
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      type: form.type,
      category: form.category,
      description: form.description,
      plannedAmount: digits(form.plannedAmount),
      actualAmount: digits(form.actualAmount),
      divisionId: form.divisionId || null,
      notes: form.notes || null,
    };
    try {
      if (editing) await apiRequest(`/api/v1/budget/${editing.id}?${qs}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await apiRequest(`/api/v1/budget?${qs}`, { method: 'POST', body: JSON.stringify(payload) });
      await reload();
      setTab(form.type);
      setOpen(false);
      toast.success(editing ? 'Pos anggaran diperbarui' : 'Pos anggaran ditambahkan');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menyimpan', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await toast.confirm({ title: `Hapus "${editing.description}"?`, confirmLabel: 'Hapus', tone: 'danger' });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/budget/${editing.id}?${qs}`, { method: 'DELETE' });
      await reload();
      setOpen(false);
    } catch (err) {
      toast.error('Gagal menghapus', (err as Error).message);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const sectionTotal = (rows: Array<{ planned: number; actual: number }>) => rows.reduce((a, r) => ({ planned: a.planned + r.planned, actual: a.actual + r.actual }), { planned: 0, actual: 0 });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Anggaran"
        description="Rencana dan realisasi biaya event. Pesanan vendor, fee talent, dan sponsor ikut terhitung otomatis."
        actions={
          !empty ? (
            <>
              <a href={`/api/v1/events/${eventId}/export?type=budget&orgSlug=${orgSlug}`} className={buttonClass('secondary', 'md')}>
                <Download className="h-4 w-4" /> Ekspor CSV
              </a>
              {canWrite && (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => openCreate()}>
                  Pos anggaran
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      {empty ? (
        <div className="card">
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="Anggaran belum dibuat"
            description="Catat rencana pengeluaran per pos (venue, produksi, konsumsi, dan lainnya) dan pemasukan seperti tiket. Realisasinya bisa diisi menyusul."
            action={
              canWrite ? (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => openCreate('EXPENSE')}>
                  Tambah pos anggaran
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <MetricGrid>
            <StatCard label="Rencana pengeluaran" value={formatRupiah(t.expensePlanned)} hint={`Terealisasi ${formatRupiah(t.expenseActual)}`} />
            <StatCard label="Rencana pemasukan" value={formatRupiah(t.incomePlanned)} hint={`Diterima ${formatRupiah(t.incomeActual)}`} />
            <StatCard
              label="Selisih rencana"
              value={formatRupiah(Math.abs(balancePlanned))}
              hint={balancePlanned >= 0 ? 'Surplus' : 'Defisit'}
              tone={balancePlanned >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              label="Kas saat ini"
              value={formatRupiah(Math.abs(balanceActual))}
              hint={balanceActual >= 0 ? 'Diterima dikurangi dibayar' : 'Lebih banyak keluar'}
              tone={balanceActual >= 0 ? 'neutral' : 'warning'}
            />
          </MetricGrid>

          <Segmented
            value={tab}
            onChange={setTab}
            items={[
              { value: 'EXPENSE', label: 'Pengeluaran' },
              { value: 'INCOME', label: 'Pemasukan' },
            ]}
          />

          {grouped.length === 0 && linked.length === 0 && (
            <div className="card">
              <EmptyState
                title={tab === 'EXPENSE' ? 'Belum ada pengeluaran' : 'Belum ada pemasukan'}
                action={canWrite ? <Button icon={<Plus className="h-4 w-4" />} onClick={() => openCreate(tab)}>Tambah pos</Button> : undefined}
              />
            </div>
          )}

          {grouped.map(([category, rows]) => {
            const total = sectionTotal(rows.map((r) => ({ planned: r.plannedAmount, actual: r.actualAmount })));
            return (
              <Card key={category} className="overflow-hidden">
                <CardHeader
                  title={category}
                  description={`${formatRupiah(total.actual)} dari ${formatRupiah(total.planned)}`}
                  actions={total.planned > 0 ? <span className="w-24"><Progress value={Math.min(100, (total.actual / total.planned) * 100)} tone={total.actual > total.planned ? 'danger' : 'accent'} /></span> : undefined}
                />
                <ul className="border-t border-border-subtle">
                  {rows.map((r) => {
                    const over = r.actualAmount > r.plannedAmount && r.plannedAmount > 0;
                    return (
                      <li key={r.id} className="flex items-center gap-3 border-b border-border-subtle px-5 py-2.5 last:border-0">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-text">{r.description}</p>
                          <p className="truncate text-[12px] text-text-muted">
                            {r.division?.name || 'Umum'}
                            {r.notes ? ` · ${r.notes}` : ''}
                          </p>
                        </div>
                        <div className="text-right num">
                          <p className={cn('text-[13px] font-medium', over ? 'text-danger' : 'text-text')}>{formatRupiah(r.actualAmount)}</p>
                          <p className="text-[11.5px] text-text-subtle">dari {formatRupiah(r.plannedAmount)}</p>
                        </div>
                        {canWrite && (
                          <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(r)} aria-label={`Ubah ${r.description}`} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}

          {linked.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-text-muted" /> {tab === 'EXPENSE' ? 'Dari pesanan vendor & talent' : 'Dari sponsor'}
                  </span>
                }
                description="Tercatat otomatis dari modul lain. Ubah di halaman Vendor, Talent, atau Sponsor."
              />
              <ul className="border-t border-border-subtle">
                {linked.map((l) => (
                  <li key={`${l.source}-${l.id}`} className="flex items-center gap-3 border-b border-border-subtle px-5 py-2.5 last:border-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-text">{l.label}</p>
                      <p className="truncate text-[12px] text-text-muted">
                        {SOURCE_LABEL[l.source]}
                        {l.division ? ` · ${l.division}` : ''}
                      </p>
                    </div>
                    <Badge tone={l.status === 'PAID' ? 'success' : 'neutral'}>{STATUS_LABEL[l.status] || l.status}</Badge>
                    <div className="w-32 text-right num">
                      <p className="text-[13px] font-medium text-text">{formatRupiah(l.actual)}</p>
                      <p className="text-[11.5px] text-text-subtle">dari {formatRupiah(l.planned)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Ubah pos anggaran' : 'Pos anggaran baru'}
        footer={
          <>
            {editing && (
              <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>
                Hapus
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="budget-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={save} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Jenis" className="sm:col-span-2">
            {() => (
              <Segmented
                value={form.type}
                onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                items={[
                  { value: 'EXPENSE', label: 'Pengeluaran' },
                  { value: 'INCOME', label: 'Pemasukan' },
                ]}
              />
            )}
          </Field>
          <Field label="Kategori" required>
            {(id) => (
              <>
                <input id={id} list="budget-categories" className="input" value={form.category} onChange={set('category')} placeholder="Produksi" required />
                <datalist id="budget-categories">
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Divisi">
            {(id) => (
              <select id={id} className="input" value={form.divisionId} onChange={set('divisionId')}>
                <option value="">Umum</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Uraian" required className="sm:col-span-2">
            {(id) => <input id={id} className="input" value={form.description} onChange={set('description')} placeholder="Sewa panggung 12×8 m" required />}
          </Field>
          <Field label="Rencana (Rp)" required>
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className="input num"
                value={form.plannedAmount ? digits(form.plannedAmount).toLocaleString('id-ID') : ''}
                onChange={set('plannedAmount')}
                placeholder="0"
                required
              />
            )}
          </Field>
          <Field label={form.type === 'EXPENSE' ? 'Sudah dibayar (Rp)' : 'Sudah diterima (Rp)'}>
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className="input num"
                value={form.actualAmount ? digits(form.actualAmount).toLocaleString('id-ID') : ''}
                onChange={set('actualAmount')}
                placeholder="0"
              />
            )}
          </Field>
          <Field label="Catatan" className="sm:col-span-2">
            {(id) => <input id={id} className="input" value={form.notes} onChange={set('notes')} placeholder="Termin, nomor invoice, dsb." />}
          </Field>
        </form>
      </Modal>
    </div>
  );
}
