'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Check, Download, MapPin, Pencil, Play, Plus, Printer, SkipForward, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  apiRequest,
  buttonClass,
  cn,
  formatTime,
  fromWibInput,
  toWibInput,
} from '@/components/ui/kit';
import { jakartaDay } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';

type Status = 'PLANNED' | 'RUNNING' | 'DONE' | 'SKIPPED';

interface Item {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  notes: string | null;
  status: Status;
  divisionId: string | null;
  division: { id: string; name: string; code: string } | null;
}

interface Props {
  orgSlug: string;
  eventId: string;
  eventName: string;
  eventStart: string;
  initialItems: Item[];
  divisions: Array<{ id: string; name: string; code: string }>;
  canWrite: boolean;
}

const STATUS: Record<Status, { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' }> = {
  PLANNED: { label: 'Terjadwal', tone: 'neutral' },
  RUNNING: { label: 'Berlangsung', tone: 'info' },
  DONE: { label: 'Selesai', tone: 'success' },
  SKIPPED: { label: 'Dilewati', tone: 'warning' },
};

function minutes(a: string, b: string) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });
}

export function RundownClient(props: Props) {
  const { orgSlug, eventId, divisions, canWrite } = props;
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const [items, setItems] = useState(props.initialItems);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [form, setForm] = useState({ title: '', startsAt: '', endsAt: '', location: '', divisionId: '', notes: '' });

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const sorted = useMemo(() => [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [items]);
  const days = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of sorted) {
      const k = jakartaDay(it.startsAt);
      map.set(k, [...(map.get(k) || []), it]);
    }
    return Array.from(map.entries());
  }, [sorted]);

  const live = sorted.find((i) => i.status === 'RUNNING') || sorted.find((i) => i.status === 'PLANNED' && new Date(i.startsAt).getTime() <= now && new Date(i.endsAt).getTime() > now);
  const next = sorted.find((i) => i.status === 'PLANNED' && new Date(i.startsAt).getTime() > now);

  const openCreate = () => {
    const last = sorted[sorted.length - 1];
    const start = last ? toWibInput(last.endsAt) : toWibInput(props.eventStart);
    const end = toWibInput(new Date(new Date(fromWibInput(start) || props.eventStart).getTime() + 30 * 60000));
    setForm({ title: '', startsAt: start, endsAt: end, location: last?.location || '', divisionId: '', notes: '' });
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (it: Item) => {
    setForm({
      title: it.title,
      startsAt: toWibInput(it.startsAt),
      endsAt: toWibInput(it.endsAt),
      location: it.location || '',
      divisionId: it.divisionId || '',
      notes: it.notes || '',
    });
    setEditing(it);
    setOpen(true);
  };

  const replace = (row: Item) => setItems((prev) => (prev.some((i) => i.id === row.id) ? prev.map((i) => (i.id === row.id ? row : i)) : [...prev, row]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: form.title,
      startsAt: fromWibInput(form.startsAt),
      endsAt: fromWibInput(form.endsAt),
      location: form.location || null,
      divisionId: form.divisionId || null,
      notes: form.notes || null,
    };
    try {
      replace(
        editing
          ? await apiRequest<Item>(`/api/v1/rundown/${editing.id}?${qs}`, { method: 'PATCH', body: JSON.stringify(payload) })
          : await apiRequest<Item>(`/api/v1/rundown?${qs}`, { method: 'POST', body: JSON.stringify(payload) })
      );
      setOpen(false);
      toast.success(editing ? 'Agenda diperbarui' : 'Agenda ditambahkan');
    } catch (err) {
      toast.error('Gagal menyimpan agenda', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (it: Item, status: Status) => {
    setBusy(it.id);
    try {
      // Starting one item finishes whatever was running before it.
      if (status === 'RUNNING') {
        const running = items.filter((i) => i.status === 'RUNNING' && i.id !== it.id);
        for (const r of running) replace(await apiRequest<Item>(`/api/v1/rundown/${r.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ status: 'DONE' }) }));
      }
      replace(await apiRequest<Item>(`/api/v1/rundown/${it.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ status }) }));
    } catch (err) {
      toast.error('Gagal mengubah status', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await toast.confirm({ title: `Hapus agenda "${editing.title}"?`, confirmLabel: 'Hapus', tone: 'danger' });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/rundown/${editing.id}?${qs}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== editing.id));
      setOpen(false);
    } catch (err) {
      toast.error('Gagal menghapus agenda', (err as Error).message);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rundown"
        description="Susunan acara menit per menit. Semua tim melihat jadwal yang sama."
        actions={
          items.length > 0 ? (
            <>
              <Button icon={<Printer className="h-4 w-4" />} onClick={() => window.print()} className="no-print">
                Cetak
              </Button>
              <a href={`/api/v1/events/${eventId}/export?type=rundown&orgSlug=${orgSlug}`} className={buttonClass('secondary', 'md', 'no-print')}>
                <Download className="h-4 w-4" /> CSV
              </a>
              {canWrite && (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate} className="no-print">
                  Tambah agenda
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      {items.length > 0 && (live || next) && (
        <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={cn('rounded-lg border p-4', live ? 'border-info/30 bg-info-subtle' : 'border-border bg-surface')}>
            <p className="text-[12px] font-medium text-text-muted">Sekarang</p>
            {live ? (
              <>
                <p className="mt-1 text-[15px] font-semibold text-text">{live.title}</p>
                <p className="mt-0.5 text-[12.5px] text-text-muted">
                  {formatTime(live.startsAt)}–{formatTime(live.endsAt)}
                  {live.location ? ` · ${live.location}` : ''}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[13px] text-text-subtle">Tidak ada agenda berjalan</p>
            )}
          </div>
          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="text-[12px] font-medium text-text-muted">Berikutnya</p>
            {next ? (
              <>
                <p className="mt-1 text-[15px] font-semibold text-text">{next.title}</p>
                <p className="mt-0.5 text-[12.5px] text-text-muted">
                  {jakartaDay(next.startsAt) === jakartaDay(new Date(now)) ? '' : `${dayLabel(next.startsAt)}, `}
                  {formatTime(next.startsAt)}
                  {next.location ? ` · ${next.location}` : ''}
                </p>
              </>
            ) : (
              <p className="mt-1 text-[13px] text-text-subtle">Semua agenda sudah lewat</p>
            )}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<CalendarRange className="h-5 w-5" />}
            title="Rundown belum disusun"
            description={canWrite ? 'Mulai dari open gate sampai acara selesai. Tiap agenda bisa diberi lokasi dan divisi penanggung jawab.' : 'Manajer event belum menyusun rundown.'}
            action={
              canWrite ? (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Tambah agenda pertama
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        days.map(([day, list]) => (
          <section key={day} className="card overflow-hidden">
            <h2 className="border-b border-border bg-surface-muted/60 px-5 py-2.5 text-[13px] font-semibold capitalize text-text">{dayLabel(list[0].startsAt)}</h2>
            <ol>
              {list.map((it) => {
                const isLive = live?.id === it.id;
                const past = it.status === 'DONE' || it.status === 'SKIPPED';
                return (
                  <li
                    key={it.id}
                    className={cn(
                      'grid grid-cols-[72px_1fr] gap-3 border-b border-border-subtle px-5 py-3 last:border-0 sm:grid-cols-[96px_1fr_auto]',
                      isLive && 'bg-info-subtle/60',
                      past && 'opacity-70'
                    )}
                  >
                    <div className="num text-[13px]">
                      <p className="font-semibold text-text">{formatTime(it.startsAt)}</p>
                      <p className="text-[12px] text-text-subtle">{minutes(it.startsAt, it.endsAt)} mnt</p>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn('text-[13.5px] font-medium text-text', it.status === 'SKIPPED' && 'line-through')}>{it.title}</p>
                        {it.status !== 'PLANNED' && <Badge tone={STATUS[it.status].tone}>{STATUS[it.status].label}</Badge>}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-text-muted">
                        <span>
                          {formatTime(it.startsAt)}–{formatTime(it.endsAt)}
                        </span>
                        {it.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {it.location}
                          </span>
                        )}
                        {it.division && <span>PIC {it.division.name}</span>}
                      </p>
                      {it.notes && <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-text-muted">{it.notes}</p>}
                    </div>
                    {canWrite && (
                      <div className="no-print col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:justify-end">
                        {it.status === 'PLANNED' && (
                          <>
                            <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} loading={busy === it.id} onClick={() => setStatus(it, 'RUNNING')}>
                              Mulai
                            </Button>
                            <Button size="sm" variant="ghost" icon={<SkipForward className="h-3.5 w-3.5" />} onClick={() => setStatus(it, 'SKIPPED')} aria-label="Lewati" />
                          </>
                        )}
                        {it.status === 'RUNNING' && (
                          <Button size="sm" icon={<Check className="h-3.5 w-3.5" />} loading={busy === it.id} onClick={() => setStatus(it, 'DONE')}>
                            Selesai
                          </Button>
                        )}
                        {past && (
                          <Button size="sm" variant="ghost" onClick={() => setStatus(it, 'PLANNED')}>
                            Batalkan
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(it)} aria-label={`Ubah ${it.title}`} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Ubah agenda' : 'Tambah agenda'}
        footer={
          <>
            {editing && (
              <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>
                Hapus
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="rundown-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="rundown-form" onSubmit={save} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Agenda" required className="sm:col-span-2">
            {(id) => <input id={id} className="input" value={form.title} onChange={set('title')} placeholder="Contoh: Open gate" required />}
          </Field>
          <Field label="Mulai (WIB)" required>
            {(id) => <input id={id} type="datetime-local" className="input" value={form.startsAt} onChange={set('startsAt')} required />}
          </Field>
          <Field label="Selesai (WIB)" required>
            {(id) => <input id={id} type="datetime-local" className="input" value={form.endsAt} onChange={set('endsAt')} required />}
          </Field>
          <Field label="Lokasi">
            {(id) => <input id={id} className="input" value={form.location} onChange={set('location')} placeholder="Main stage" />}
          </Field>
          <Field label="Divisi PIC">
            {(id) => (
              <select id={id} className="input" value={form.divisionId} onChange={set('divisionId')}>
                <option value="">Tidak ada</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Catatan" className="sm:col-span-2" hint="Cue teknis, kebutuhan MC, atau info untuk kru.">
            {(id) => <textarea id={id} className="input min-h-[72px]" value={form.notes} onChange={set('notes')} />}
          </Field>
        </form>
      </Modal>
    </div>
  );
}
