'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Package, Plus, Search, Shirt, PackageCheck, AlertTriangle, Pencil, Check } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, PageHeader, Progress, StatCard, Tabs, apiRequest, cn, formatDate } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface Item {
  id: string;
  category: string;
  name: string;
  variant: string | null;
  totalStock: number;
  distributed: number;
}

interface PickupLookup {
  volunteer: { id: string; code: string; fullName: string; shirtSize: string | null; divisionName: string | null; registrationStatus: string };
  entitled: Array<{ id: string; name: string; category: string; remaining: number }>;
  taken: Array<{ id: string; name: string; takenAt: string | null }>;
}

interface Props {
  orgSlug: string;
  eventId: string;
  canWrite: boolean;
  items: Item[];
  shirtDemand: Array<{ size: string; count: number }>;
  recent: Array<{ id: string; itemName: string; takenAt: string | null; volunteerName: string; volunteerCode: string }>;
}

const CATEGORY_LABEL: Record<string, string> = {
  SHIRT: 'Kaos',
  ID_CARD: 'ID card',
  LANYARD: 'Lanyard',
  WRISTBAND: 'Gelang',
  OTHER: 'Lainnya',
};

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

export function PreEventClient({ orgSlug, eventId, canWrite, items, shirtDemand, recent }: Props) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const [tab, setTab] = useState<'stock' | 'pickup'>('stock');

  // Add item
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ category: 'SHIRT', name: '', variant: '', totalStock: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit stock
  const [editing, setEditing] = useState<Item | null>(null);
  const [stockValue, setStockValue] = useState('');

  // Pickup
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState<PickupLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [recording, setRecording] = useState(false);

  const totals = useMemo(() => {
    const stock = items.reduce((a, i) => a + i.totalStock, 0);
    const out = items.reduce((a, i) => a + i.distributed, 0);
    const low = items.filter((i) => i.totalStock > 0 && (i.totalStock - i.distributed) / i.totalStock < 0.1).length;
    return { stock, out, low };
  }, [items]);

  const sizeRows = useMemo(() => {
    const sizes = new Set<string>([...shirtDemand.map((d) => d.size.toUpperCase()), ...items.filter((i) => i.category === 'SHIRT' && i.variant).map((i) => i.variant!.toUpperCase())]);
    return Array.from(sizes)
      .sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b))
      .map((size) => {
        const demand = shirtDemand.find((d) => d.size.toUpperCase() === size)?.count || 0;
        const stock = items.filter((i) => i.category === 'SHIRT' && i.variant?.toUpperCase() === size).reduce((a, i) => a + i.totalStock, 0);
        return { size, demand, stock, gap: stock - demand };
      });
  }, [items, shirtDemand]);

  const submitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const stock = Number(form.totalStock);
    if (!form.name.trim()) return setFormError('Nama barang wajib diisi');
    if (form.category === 'SHIRT' && !form.variant.trim()) return setFormError('Ukuran kaos wajib diisi');
    if (!Number.isInteger(stock) || stock < 0) return setFormError('Stok harus angka bulat 0 atau lebih');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/inventory?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ ...form, totalStock: stock }),
      });
      toast.success('Barang ditambahkan', form.name);
      setAddOpen(false);
      setForm({ category: 'SHIRT', name: '', variant: '', totalStock: '' });
      router.refresh();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);
    const stock = Number(stockValue);
    if (!Number.isInteger(stock) || stock < editing.distributed) {
      return setFormError(`Stok minimal ${editing.distributed} (sudah diambil)`);
    }
    setSaving(true);
    try {
      await apiRequest(`/api/v1/inventory/${editing.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ totalStock: stock }) });
      toast.success('Stok diperbarui', `${editing.name}: ${stock}`);
      setEditing(null);
      router.refresh();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!code.trim()) return;
    setSearching(true);
    setLookupError(null);
    setLookup(null);
    try {
      const data = await apiRequest<PickupLookup>(`/api/v1/inventory/pickup?${qs}&code=${encodeURIComponent(code.trim())}`);
      setLookup(data);
      setSelected(data.entitled.filter((i) => i.remaining > 0).map((i) => i.id));
    } catch (err) {
      setLookupError((err as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const recordPickup = async () => {
    if (!lookup || selected.length === 0) return;
    setRecording(true);
    try {
      await apiRequest(`/api/v1/inventory/pickup?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ volunteerId: lookup.volunteer.id, itemIds: selected }),
      });
      toast.success('Pengambilan tercatat', `${lookup.volunteer.fullName} · ${selected.length} barang`);
      setLookup(null);
      setCode('');
      router.refresh();
    } catch (err) {
      toast.error('Gagal mencatat', (err as Error).message);
    } finally {
      setRecording(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pra-event"
        description="Stok perlengkapan dan pengambilan kaos, ID card, serta atribut volunteer."
        actions={
          canWrite && (
            <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => { setFormError(null); setAddOpen(true); }}>
              Tambah barang
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Jenis barang" value={items.length} icon={<Package className="h-4 w-4" />} />
        <StatCard label="Total stok" value={totals.stock} />
        <StatCard label="Sudah diambil" value={totals.out} hint={totals.stock ? `${Math.round((totals.out / totals.stock) * 100)}% dari stok` : undefined} tone="success" />
        <StatCard label="Stok menipis" value={totals.low} hint="Sisa di bawah 10%" tone={totals.low ? 'warning' : 'neutral'} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'stock', label: 'Stok barang', count: items.length },
          { value: 'pickup', label: 'Pos pengambilan' },
        ]}
      />

      {tab === 'stock' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2 overflow-hidden p-0">
            {items.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="Belum ada barang"
                description="Tambahkan kaos per ukuran, ID card, dan lanyard agar pengambilan bisa dicatat."
                action={canWrite && <Button size="sm" variant="primary" onClick={() => setAddOpen(true)}>Tambah barang</Button>}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Barang</th>
                      <th>Kategori</th>
                      <th className="text-right">Stok</th>
                      <th className="w-[180px]">Diambil</th>
                      <th className="text-right">Sisa</th>
                      {canWrite && <th className="w-12" />}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => {
                      const left = i.totalStock - i.distributed;
                      const pct = i.totalStock ? Math.round((i.distributed / i.totalStock) * 100) : 0;
                      const low = i.totalStock > 0 && left / i.totalStock < 0.1;
                      return (
                        <tr key={i.id}>
                          <td>
                            <div className="font-medium text-text">{i.name}</div>
                            {i.variant && <div className="text-xs text-text-muted">Ukuran {i.variant}</div>}
                          </td>
                          <td><Badge>{CATEGORY_LABEL[i.category] || i.category}</Badge></td>
                          <td className="text-right tabular-nums">{i.totalStock}</td>
                          <td>
                            <div className="flex items-center gap-2">
                              <Progress value={pct} tone={low ? 'warning' : 'accent'} className="flex-1" />
                              <span className="w-9 text-right text-xs tabular-nums text-text-muted">{i.distributed}</span>
                            </div>
                          </td>
                          <td className={cn('text-right font-medium tabular-nums', low ? 'text-warning' : 'text-text')}>{left}</td>
                          {canWrite && (
                            <td>
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Ubah stok ${i.name}`}
                                onClick={() => { setFormError(null); setEditing(i); setStockValue(String(i.totalStock)); }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Kebutuhan kaos" description="Volunteer diterima vs stok per ukuran" />
            <div className="px-5 pb-4">
            {sizeRows.length === 0 ? (
              <p className="text-sm text-text-muted">Belum ada data ukuran.</p>
            ) : (
              <ul className="divide-y divide-border">
                {sizeRows.map((r) => (
                  <li key={r.size} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="flex items-center gap-2">
                      <Shirt className="h-4 w-4 text-text-muted" />
                      <span className="w-10 font-medium">{r.size}</span>
                    </span>
                    <span className="text-text-muted tabular-nums">{r.demand} butuh · {r.stock} stok</span>
                    {r.gap < 0 ? (
                      <Badge tone="danger">Kurang {-r.gap}</Badge>
                    ) : (
                      <Badge tone="success">Cukup</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Cari volunteer" description="Masukkan kode volunteer dari ID card, misal VOL-0001." />
            <div className="px-5 pb-5">
            <form onSubmit={search} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  className="input pl-9 font-mono uppercase"
                  placeholder="VOL-0001"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoFocus
                  aria-label="Kode volunteer"
                />
              </div>
              <Button type="submit" variant="primary" loading={searching}>Cari</Button>
            </form>

            {lookupError && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-subtle p-3 text-sm text-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {lookupError}
              </div>
            )}

            {lookup && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted p-4">
                  <div>
                    <div className="font-semibold text-text">{lookup.volunteer.fullName}</div>
                    <div className="text-sm text-text-muted">
                      <span className="font-mono">{lookup.volunteer.code}</span>
                      {lookup.volunteer.divisionName && ` · ${lookup.volunteer.divisionName}`}
                      {lookup.volunteer.shirtSize && ` · Kaos ${lookup.volunteer.shirtSize}`}
                    </div>
                  </div>
                  {lookup.volunteer.registrationStatus !== 'APPROVED' && <Badge tone="warning">Belum diterima</Badge>}
                </div>

                {lookup.volunteer.registrationStatus !== 'APPROVED' ? (
                  <p className="text-sm text-text-muted">Volunteer ini belum diterima, jadi belum bisa mengambil perlengkapan.</p>
                ) : lookup.entitled.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-success"><PackageCheck className="h-4 w-4" /> Semua perlengkapan sudah diambil.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-text">Barang yang diserahkan</div>
                    {lookup.entitled.map((i) => {
                      const empty = i.remaining <= 0;
                      const checked = selected.includes(i.id);
                      return (
                        <label
                          key={i.id}
                          className={cn(
                            'flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition-colors',
                            checked ? 'border-accent/40 bg-accent-subtle' : 'border-border hover:bg-surface-muted',
                            empty && 'cursor-not-allowed opacity-50'
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-[rgb(var(--accent))]"
                              disabled={empty}
                              checked={checked}
                              onChange={(e) => setSelected((s) => (e.target.checked ? [...s, i.id] : s.filter((x) => x !== i.id)))}
                            />
                            {i.name}
                          </span>
                          <span className="text-xs text-text-muted">{empty ? 'Stok habis' : `Sisa ${i.remaining}`}</span>
                        </label>
                      );
                    })}
                    {canWrite && (
                      <Button variant="primary" className="mt-2 w-full sm:w-auto" icon={<Check className="h-4 w-4" />} loading={recording} disabled={selected.length === 0} onClick={recordPickup}>
                        Catat pengambilan ({selected.length})
                      </Button>
                    )}
                  </div>
                )}

                {lookup.taken.length > 0 && (
                  <div className="text-sm">
                    <div className="mb-1 font-medium text-text">Sudah diambil</div>
                    <ul className="space-y-1 text-text-muted">
                      {lookup.taken.map((t) => (
                        <li key={t.id}>{t.name}{t.takenAt && ` · ${formatDate(t.takenAt, true)}`}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Pengambilan terakhir" />
            <div className="px-5 pb-4">
            {recent.length === 0 ? (
              <p className="text-sm text-text-muted">Belum ada pengambilan.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((r) => (
                  <li key={r.id} className="py-2.5 text-sm">
                    <div className="font-medium text-text">{r.volunteerName}</div>
                    <div className="text-xs text-text-muted">{r.itemName}{r.takenAt && ` · ${formatDate(r.takenAt, true)}`}</div>
                  </li>
                ))}
              </ul>
            )}
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah barang"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>Batal</Button>
            <Button type="submit" variant="primary" form="item-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        <form id="item-form" onSubmit={submitItem} className="space-y-4">
          <Field label="Kategori" required>
            {(id) => (
              <select id={id} className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {Object.entries(CATEGORY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
          </Field>
          <Field label="Nama barang" required>
            {(id) => <input id={id} className="input" placeholder="Kaos volunteer" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={form.category === 'SHIRT' ? 'Ukuran' : 'Varian'} required={form.category === 'SHIRT'}>
              {(id) => <input id={id} className="input uppercase" placeholder={form.category === 'SHIRT' ? 'M' : 'Opsional'} value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} />}
            </Field>
            <Field label="Stok awal" required>
              {(id) => <input id={id} type="number" min={0} className="input" value={form.totalStock} onChange={(e) => setForm({ ...form, totalStock: e.target.value })} />}
            </Field>
          </div>
          {formError && <p className="text-sm text-danger">{formError}</p>}
        </form>
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Ubah stok ${editing?.name || ''}`}
        description={editing ? `Sudah diambil ${editing.distributed}. Perubahan stok dicatat di log aktivitas.` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Batal</Button>
            <Button type="submit" variant="primary" form="stock-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        <form id="stock-form" onSubmit={submitStock} className="space-y-3">
          <Field label="Total stok" required>
            {(id) => <input id={id} type="number" min={editing?.distributed || 0} className="input" value={stockValue} onChange={(e) => setStockValue(e.target.value)} />}
          </Field>
          {formError && <p className="text-sm text-danger">{formError}</p>}
        </form>
      </Modal>
    </div>
  );
}
