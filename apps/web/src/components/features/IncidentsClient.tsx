'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, MapPin, Plus, RotateCcw, ShieldAlert } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Segmented,
  Tabs,
  apiRequest,
  buttonClass,
  cn,
  formatDate,
  formatTime,
} from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

type Category = 'MEDICAL' | 'SECURITY' | 'TECHNICAL' | 'CROWD' | 'LOST_FOUND' | 'OTHER';
type Severity = 'LOW' | 'MEDIUM' | 'HIGH';

interface Incident {
  id: string;
  title: string;
  description: string | null;
  category: Category;
  severity: Severity;
  location: string | null;
  status: 'OPEN' | 'RESOLVED';
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporterName: string;
  resolverName: string | null;
}

const CATEGORY: Record<Category, string> = {
  MEDICAL: 'Medis',
  SECURITY: 'Keamanan',
  TECHNICAL: 'Teknis',
  CROWD: 'Kerumunan',
  LOST_FOUND: 'Barang hilang/temuan',
  OTHER: 'Lainnya',
};
const SEVERITY: Record<Severity, { label: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  LOW: { label: 'Ringan', tone: 'neutral' },
  MEDIUM: { label: 'Sedang', tone: 'warning' },
  HIGH: { label: 'Tinggi', tone: 'danger' },
};

const emptyForm = { title: '', description: '', category: 'MEDICAL' as Category, severity: 'MEDIUM' as Severity, location: '' };

export function IncidentsClient({ orgSlug, eventId, initialItems, canWrite }: { orgSlug: string; eventId: string; initialItems: Incident[]; canWrite: boolean }) {
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const [items, setItems] = useState(initialItems);
  const [tab, setTab] = useState<'OPEN' | 'RESOLVED'>('OPEN');
  const [reporting, setReporting] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [resolving, setResolving] = useState<Incident | null>(null);
  const [resolution, setResolution] = useState('');
  const [saving, setSaving] = useState(false);

  const openCount = items.filter((i) => i.status === 'OPEN').length;
  const visible = useMemo(
    () =>
      items
        .filter((i) => i.status === tab)
        .sort((a, b) => (tab === 'OPEN' ? ['HIGH', 'MEDIUM', 'LOW'].indexOf(a.severity) - ['HIGH', 'MEDIUM', 'LOW'].indexOf(b.severity) : 0) || b.createdAt.localeCompare(a.createdAt)),
    [items, tab]
  );

  const replace = (row: Incident) => setItems((prev) => (prev.some((i) => i.id === row.id) ? prev.map((i) => (i.id === row.id ? row : i)) : [row, ...prev]));

  const report = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      replace(
        await apiRequest<Incident>(`/api/v1/incidents?${qs}`, {
          method: 'POST',
          body: JSON.stringify({ ...form, description: form.description || null, location: form.location || null }),
        })
      );
      setReporting(false);
      setTab('OPEN');
      toast.success('Insiden dicatat', form.severity === 'HIGH' ? 'Manajer event dan ketua divisi sudah diberi notifikasi.' : undefined);
    } catch (err) {
      toast.error('Gagal mencatat insiden', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const resolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    setSaving(true);
    try {
      replace(await apiRequest<Incident>(`/api/v1/incidents/${resolving.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ resolution }) }));
      setResolving(null);
      toast.success('Insiden ditandai tertangani');
    } catch (err) {
      toast.error('Gagal menyimpan', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const reopen = async (i: Incident) => {
    try {
      replace(await apiRequest<Incident>(`/api/v1/incidents/${i.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ reopen: true }) }));
      setTab('OPEN');
    } catch (err) {
      toast.error('Gagal membuka kembali', (err as Error).message);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openReport = () => {
    setForm(emptyForm);
    setReporting(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Insiden"
        description="Catatan kejadian selama acara: medis, keamanan, teknis, sampai barang hilang."
        meta={openCount > 0 ? <span className="font-medium text-danger">{openCount} belum tertangani</span> : items.length > 0 ? <span>Semua insiden tertangani</span> : undefined}
        actions={
          items.length > 0 ? (
            <>
              <a href={`/api/v1/events/${eventId}/export?type=incidents&orgSlug=${orgSlug}`} className={buttonClass('secondary', 'md')}>
                <Download className="h-4 w-4" /> CSV
              </a>
              {canWrite && (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openReport}>
                  Laporkan insiden
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" />}
            title="Belum ada insiden"
            description="Semoga tetap begitu. Kalau ada kejadian di lapangan, catat di sini supaya tim lain tahu dan penanganannya terlacak."
            action={
              canWrite ? (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openReport}>
                  Laporkan insiden
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'OPEN', label: 'Belum tertangani', count: openCount },
              { value: 'RESOLVED', label: 'Tertangani', count: items.length - openCount },
            ]}
          />
          {visible.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-text-subtle">{tab === 'OPEN' ? 'Tidak ada insiden terbuka.' : 'Belum ada insiden yang ditangani.'}</p>
          ) : (
            <ul className="space-y-3">
              {visible.map((i) => (
                <li
                  key={i.id}
                  className={cn('card p-4', i.status === 'OPEN' && i.severity === 'HIGH' && 'border-danger/40 ring-1 ring-danger/15')}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {i.severity === 'HIGH' && i.status === 'OPEN' && <AlertTriangle className="h-4 w-4 text-danger" />}
                        <p className="text-[14px] font-semibold text-text">{i.title}</p>
                        <Badge tone={SEVERITY[i.severity].tone}>{SEVERITY[i.severity].label}</Badge>
                        <Badge>{CATEGORY[i.category]}</Badge>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-text-muted">
                        <span>
                          {formatDate(i.createdAt)} · {formatTime(i.createdAt)} oleh {i.reporterName}
                        </span>
                        {i.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {i.location}
                          </span>
                        )}
                      </p>
                      {i.description && <p className="mt-2 whitespace-pre-wrap text-[13px] text-text">{i.description}</p>}
                      {i.status === 'RESOLVED' && (
                        <div className="mt-3 rounded-md bg-success-subtle px-3 py-2 text-[12.5px] text-text">
                          <p className="flex items-center gap-1.5 font-medium text-success">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ditangani {i.resolverName} · {i.resolvedAt ? formatTime(i.resolvedAt) : ''}
                          </p>
                          {i.resolution && <p className="mt-0.5 whitespace-pre-wrap">{i.resolution}</p>}
                        </div>
                      )}
                    </div>
                    {canWrite && (
                      <div className="flex-shrink-0">
                        {i.status === 'OPEN' ? (
                          <Button
                            size="sm"
                            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setResolution('');
                              setResolving(i);
                            }}
                          >
                            Tandai tertangani
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => reopen(i)}>
                            Buka lagi
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Modal
        open={reporting}
        onClose={() => setReporting(false)}
        title="Laporkan insiden"
        description="Insiden prioritas tinggi langsung dikirim sebagai notifikasi ke manajer event dan ketua divisi."
        footer={
          <>
            <Button onClick={() => setReporting(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="incident-form" loading={saving}>
              Catat insiden
            </Button>
          </>
        }
      >
        <form id="incident-form" onSubmit={report} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Apa yang terjadi?" required className="sm:col-span-2">
            {(id) => <input id={id} className="input" value={form.title} onChange={set('title')} placeholder="Penonton pingsan di depan panggung" required />}
          </Field>
          <Field label="Kategori">
            {(id) => (
              <select id={id} className="input" value={form.category} onChange={set('category')}>
                {(Object.keys(CATEGORY) as Category[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY[c]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Lokasi">
            {(id) => <input id={id} className="input" value={form.location} onChange={set('location')} placeholder="Barikade depan, sisi kiri" />}
          </Field>
          <Field label="Tingkat" className="sm:col-span-2">
            {() => (
              <Segmented
                value={form.severity}
                onChange={(v) => setForm((f) => ({ ...f, severity: v }))}
                items={(Object.keys(SEVERITY) as Severity[]).map((s) => ({ value: s, label: SEVERITY[s].label }))}
              />
            )}
          </Field>
          <Field label="Keterangan" className="sm:col-span-2">
            {(id) => <textarea id={id} className="input min-h-[80px]" value={form.description} onChange={set('description')} placeholder="Kondisi, siapa yang menangani, tindakan awal." />}
          </Field>
        </form>
      </Modal>

      <Modal
        open={!!resolving}
        onClose={() => setResolving(null)}
        title="Tandai tertangani"
        description={resolving?.title}
        footer={
          <>
            <Button onClick={() => setResolving(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="resolve-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="resolve-form" onSubmit={resolve}>
          <Field label="Penanganan" hint="Contoh: dibawa ke pos medis, sudah pulih dan kembali ke area penonton.">
            {(id) => <textarea id={id} className="input min-h-[96px]" value={resolution} onChange={(e) => setResolution(e.target.value)} autoFocus />}
          </Field>
        </form>
      </Modal>
    </div>
  );
}
