'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, MapPin, Plus, Pencil, CalendarRange, ArrowRight, Check } from 'lucide-react';
import { Actor } from '@eventops/shared';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SearchInput,
  Badge,
  apiRequest,
  formatDate,
  buttonClass,
  cn,
} from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';

export interface EventData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  venueName: string | null;
  venueAddress: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  currentPhase: string;
  expectedAttendees: number | null;
  divisionsCount: number;
  volunteersCount: number;
  committeeCount: number;
  shiftsCount: number;
}

interface EventsClientProps {
  initialEvents: EventData[];
  actor: Actor;
  orgSlug: string;
  orgName: string;
  teamCount?: number;
}

const PHASE_LABEL: Record<string, string> = {
  PRE_EVENT: 'Pra-event',
  DAY_OF: 'Hari H',
  POST_EVENT: 'Pasca-event',
  CLOSED: 'Selesai',
};

type FormState = {
  name: string;
  description: string;
  venueName: string;
  venueAddress: string;
  startsAt: string;
  endsAt: string;
  expectedAttendees: string;
  status: string;
  currentPhase: string;
};

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  venueName: '',
  venueAddress: '',
  startsAt: '',
  endsAt: '',
  expectedAttendees: '',
  status: 'ACTIVE',
  currentPhase: 'PRE_EVENT',
};

/** datetime-local wants local wall-clock time, not UTC ISO. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function GettingStarted({ orgSlug, teamCount, onCreate }: { orgSlug: string; teamCount: number; onCreate: () => void }) {
  const steps = [
    {
      title: 'Buat organisasi',
      body: 'Ruang kerja EO Anda sudah siap.',
      done: true,
    },
    {
      title: 'Buat event pertama',
      body: 'Nama, tanggal, lokasi, dan perkiraan jumlah pengunjung.',
      done: false,
      action: (
        <Button size="sm" variant="primary" icon={<Plus className="w-3.5 h-3.5" />} onClick={onCreate}>
          Buat event
        </Button>
      ),
    },
    {
      title: 'Undang tim inti',
      body: 'Tambahkan Admin dan calon kepala divisi di Pengaturan, lalu tunjuk mereka sebagai kepala divisi.',
      done: teamCount > 1,
      action: (
        <Link href={`/${orgSlug}/settings?tab=team`} className={buttonClass('secondary', 'sm')}>
          Kelola tim
        </Link>
      ),
    },
    {
      title: 'Susun divisi dan shift',
      body: 'Divisi menentukan siapa melihat apa. Shift dipakai untuk check-in volunteer.',
      done: false,
    },
    {
      title: 'Rekrut volunteer',
      body: 'Tambah satu per satu atau impor CSV, lalu setujui pendaftar.',
      done: false,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-1 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[14px] font-semibold text-text">Mulai menyiapkan EO Anda</h2>
          <p className="text-[13px] text-text-muted">Lima langkah sampai tim siap bekerja di event pertama.</p>
        </div>
        <span className="text-[12px] font-medium text-text-muted num">
          {doneCount} dari {steps.length} selesai
        </span>
      </div>
      <ol>
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-start gap-4 border-b border-border-subtle px-5 py-4 last:border-b-0">
            <span
              className={cn(
                'mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold num',
                step.done ? 'border-success bg-success text-white' : 'border-border-strong text-text-muted'
              )}
            >
              {step.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('text-[13.5px] font-medium', step.done ? 'text-text-muted line-through decoration-border-strong' : 'text-text')}>
                {step.title}
              </p>
              <p className="mt-0.5 text-[13px] text-text-muted">{step.body}</p>
            </div>
            {!step.done && step.action && <div className="flex-shrink-0">{step.action}</div>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function EventsClient({ initialEvents, actor, orgSlug, orgName, teamCount = 1 }: EventsClientProps) {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; event: EventData } | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN';

  useEffect(() => {
    if (params.get('new') === '1' && canManage) openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (ev: EventData) => {
    setForm({
      name: ev.name,
      description: ev.description || '',
      venueName: ev.venueName || '',
      venueAddress: ev.venueAddress || '',
      startsAt: toLocalInput(ev.startsAt),
      endsAt: toLocalInput(ev.endsAt),
      expectedAttendees: ev.expectedAttendees ? String(ev.expectedAttendees) : '',
      status: ev.status,
      currentPhase: ev.currentPhase,
    });
    setError(null);
    setModal({ mode: 'edit', event: ev });
  };

  const closeModal = () => {
    setModal(null);
    if (params.get('new')) router.replace(`/${orgSlug}/events`);
  };

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError('Nama event wajib diisi');
    if (!form.startsAt || !form.endsAt) return setError('Tanggal mulai dan selesai wajib diisi');
    if (new Date(form.endsAt) <= new Date(form.startsAt)) return setError('Tanggal selesai harus setelah tanggal mulai');

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      venueName: form.venueName.trim() || undefined,
      venueAddress: form.venueAddress.trim() || undefined,
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: new Date(form.endsAt).toISOString(),
      expectedAttendees: form.expectedAttendees ? Number(form.expectedAttendees) : undefined,
      ...(modal?.mode === 'edit' ? { status: form.status, currentPhase: form.currentPhase } : {}),
    };

    setSaving(true);
    try {
      if (modal?.mode === 'edit') {
        await apiRequest(`/api/v1/events/${modal.event.id}?orgSlug=${orgSlug}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Event diperbarui');
        setModal(null);
        router.refresh();
      } else {
        const created = await apiRequest<{ id: string }>(`/api/v1/events?orgSlug=${orgSlug}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Event dibuat', 'Lanjutkan dengan menyusun divisi.');
        router.push(`/${orgSlug}/events/${created.id}/divisions`);
        router.refresh();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialEvents;
    return initialEvents.filter(
      (ev) => ev.name.toLowerCase().includes(q) || (ev.venueName || '').toLowerCase().includes(q)
    );
  }, [initialEvents, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Event"
        description={`Semua event milik ${orgName}.`}
        actions={
          canManage &&
          initialEvents.length > 0 && (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Buat event
            </Button>
          )
        }
      />

      {initialEvents.length === 0 ? (
        canManage ? (
          <GettingStarted orgSlug={orgSlug} teamCount={teamCount} onCreate={openCreate} />
        ) : (
          <Card>
            <EmptyState
              icon={<CalendarRange className="w-5 h-5" />}
              title="Belum ada event"
              description="Anda belum ditambahkan ke event mana pun. Minta pengelola EO menambahkan email Anda ke tim event."
            />
          </Card>
        )
      ) : (
        <>
          {initialEvents.length > 3 && (
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama event atau lokasi" className="max-w-sm" />
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((ev) => (
              <Card key={ev.id} className="flex flex-col p-5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={ev.status} context="event" />
                  <Badge tone="accent">{PHASE_LABEL[ev.currentPhase] || ev.currentPhase}</Badge>
                </div>
                <Link
                  href={`/${orgSlug}/events/${ev.id}/overview`}
                  className="mt-3 text-base font-semibold leading-snug text-text hover:text-accent"
                >
                  {ev.name}
                </Link>
                {ev.description && <p className="mt-1 line-clamp-2 text-[13px] text-text-muted">{ev.description}</p>}

                <dl className="mt-4 space-y-1.5 text-[13px] text-text-muted">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-text-subtle flex-shrink-0" />
                    <span>
                      {formatDate(ev.startsAt)} – {formatDate(ev.endsAt)}
                    </span>
                  </div>
                  {ev.venueName && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-text-subtle flex-shrink-0" />
                      <span className="truncate">{ev.venueName}</span>
                    </div>
                  )}
                </dl>

                <div className="mt-4 grid grid-cols-3 divide-x divide-border rounded-lg border border-border text-center">
                  {[
                    ['Divisi', ev.divisionsCount],
                    ['Panitia', ev.committeeCount],
                    ['Volunteer', ev.volunteersCount],
                  ].map(([label, n]) => (
                    <div key={label} className="py-2">
                      <div className="text-sm font-semibold tabular-nums">{n}</div>
                      <div className="text-[11px] text-text-muted">{label}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 pt-1">
                  {canManage ? (
                    <Button variant="ghost" size="sm" icon={<Pencil className="w-3.5 h-3.5" />} onClick={() => openEdit(ev)}>
                      Ubah
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Link
                    href={`/${orgSlug}/events/${ev.id}/overview`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent-hover"
                  >
                    Buka event <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
          {filtered.length === 0 && (
            <p className="text-sm text-text-muted">Tidak ada event yang cocok dengan “{search}”.</p>
          )}
        </>
      )}

      <Modal
        open={!!modal}
        onClose={closeModal}
        title={modal?.mode === 'edit' ? 'Ubah event' : 'Buat event'}
        description={modal?.mode === 'create' ? 'Tahap pra-event, hari H, dan pasca-event dibuat otomatis dari tanggal ini.' : undefined}
        size="lg"
        footer={
          <>
            <Button onClick={closeModal}>Batal</Button>
            <Button variant="primary" type="submit" form="event-form" loading={saving}>
              {modal?.mode === 'edit' ? 'Simpan perubahan' : 'Buat event'}
            </Button>
          </>
        }
      >
        <form id="event-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama event" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={form.name} onChange={set('name')} className="input" placeholder="Festival Musik 2027" autoFocus />
            )}
          </Field>
          <Field label="Deskripsi" className="sm:col-span-2">
            {(id) => <textarea id={id} rows={2} value={form.description} onChange={set('description')} className="input" />}
          </Field>
          <Field label="Mulai" required>
            {(id) => <input id={id} type="datetime-local" value={form.startsAt} onChange={set('startsAt')} className="input" />}
          </Field>
          <Field label="Selesai" required>
            {(id) => <input id={id} type="datetime-local" value={form.endsAt} onChange={set('endsAt')} className="input" />}
          </Field>
          <Field label="Nama venue">
            {(id) => <input id={id} value={form.venueName} onChange={set('venueName')} className="input" />}
          </Field>
          <Field label="Target pengunjung">
            {(id) => (
              <input id={id} type="number" min={0} value={form.expectedAttendees} onChange={set('expectedAttendees')} className="input" />
            )}
          </Field>
          <Field label="Alamat venue" className="sm:col-span-2">
            {(id) => <input id={id} value={form.venueAddress} onChange={set('venueAddress')} className="input" />}
          </Field>
          {modal?.mode === 'edit' && (
            <>
              <Field label="Status">
                {(id) => (
                  <select id={id} value={form.status} onChange={set('status')} className="input">
                    <option value="DRAFT">Draft</option>
                    <option value="ACTIVE">Aktif</option>
                    <option value="ARCHIVED">Diarsipkan</option>
                  </select>
                )}
              </Field>
              <Field label="Fase saat ini">
                {(id) => (
                  <select id={id} value={form.currentPhase} onChange={set('currentPhase')} className="input">
                    {Object.entries(PHASE_LABEL).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </>
          )}
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </div>
  );
}
