'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Mic2, CalendarPlus, Trash2, Phone, Mail } from 'lucide-react';
import { Actor } from '@eventops/shared';
import { TalentCommLog, CommRow, CHANNELS } from './talent-comm-log';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Tabs, apiRequest, formatDate, formatRupiah } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface TalentShowData {
  id: string;
  stageName: string;
  startsAt: string;
  endsAt: string;
}

interface TalentData {
  id: string;
  name: string;
  category: string;
  managementName: string | null;
  managementContact: string | null;
  managementEmail: string | null;
  riderNotes: string | null;
  fee: number | null;
  contractStatus: string;
  shows: TalentShowData[];
  communications: CommRow[];
}

interface TalentsClientProps {
  initialTalents: TalentData[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

const CONTRACT: Record<string, { label: string; tone: 'neutral' | 'success' | 'danger' }> = {
  DRAFT: { label: 'Kontrak draft', tone: 'neutral' },
  SIGNED: { label: 'Kontrak ditandatangani', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
};

const time = (d: string) => new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const dayKey = (d: string) =>
  new Date(d).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });

export function TalentsClient({ initialTalents, actor, orgSlug, eventId }: TalentsClientProps) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const canManage = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER' || actor.eventRole === 'TALENT_MANAGER';

  const [tab, setTab] = useState<'talents' | 'rundown'>('talents');
  const [talentOpen, setTalentOpen] = useState(false);
  const [talentForm, setTalentForm] = useState({
    name: '',
    category: 'Musik',
    managementName: '',
    managementContact: '',
    managementEmail: '',
    fee: '',
    riderNotes: '',
  });
  const [showFor, setShowFor] = useState<TalentData | null>(null);
  const [commFor, setCommFor] = useState<string | null>(null);
  const [showForm, setShowForm] = useState({ stageName: '', startsAt: '', endsAt: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const talents = initialTalents;
  const commTalent = talents.find((t) => t.id === commFor) || null;

  const rundown = useMemo(() => {
    const all = talents
      .flatMap((t) => t.shows.map((s) => ({ ...s, talent: t.name })))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const groups = new Map<string, typeof all>();
    for (const s of all) {
      const k = dayKey(s.startsAt);
      groups.set(k, [...(groups.get(k) || []), s]);
    }
    return Array.from(groups.entries());
  }, [talents]);

  const submitTalent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!talentForm.name.trim()) return setError('Nama talent wajib diisi');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/talents?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          name: talentForm.name.trim(),
          category: talentForm.category,
          managementName: talentForm.managementName || undefined,
          managementContact: talentForm.managementContact || undefined,
          managementEmail: talentForm.managementEmail || undefined,
          fee: talentForm.fee ? Number(talentForm.fee) : undefined,
          riderNotes: talentForm.riderNotes || undefined,
        }),
      });
      toast.success('Talent ditambahkan', talentForm.name);
      setTalentOpen(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitShow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showFor) return;
    setError(null);
    if (!showForm.stageName.trim() || !showForm.startsAt || !showForm.endsAt) return setError('Panggung dan waktu wajib diisi');
    if (new Date(showForm.endsAt) <= new Date(showForm.startsAt)) return setError('Waktu selesai harus setelah waktu mulai');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/talents/${showFor.id}/shows?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          stageName: showForm.stageName.trim(),
          startsAt: new Date(showForm.startsAt).toISOString(),
          endsAt: new Date(showForm.endsAt).toISOString(),
        }),
      });
      toast.success('Jadwal tampil ditambahkan', showFor.name);
      setShowFor(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setContract = async (t: TalentData, contractStatus: string) => {
    try {
      await apiRequest(`/api/v1/talents/${t.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ contractStatus }) });
      toast.success('Status kontrak diperbarui');
      router.refresh();
    } catch (err) {
      toast.error('Gagal memperbarui kontrak', (err as Error).message);
    }
  };

  const remove = async (t: TalentData) => {
    const ok = await toast.confirm({
      title: `Hapus ${t.name}?`,
      message: 'Semua jadwal tampil talent ini ikut terhapus.',
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/talents/${t.id}?${qs}`, { method: 'DELETE' });
      toast.success('Talent dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus talent', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Talent"
        description="Pengisi acara, kontrak, rider teknis, dan jadwal tampil."
        actions={
          canManage && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setTalentForm({ name: '', category: 'Musik', managementName: '', managementContact: '', managementEmail: '', fee: '', riderNotes: '' });
                setError(null);
                setTalentOpen(true);
              }}
            >
              Tambah talent
            </Button>
          )
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'talents', label: 'Daftar talent', count: talents.length },
          { value: 'rundown', label: 'Jadwal tampil', count: talents.reduce((a, t) => a + t.shows.length, 0) },
        ]}
      />

      {tab === 'talents' ? (
        talents.length === 0 ? (
          <Card>
            <EmptyState icon={<Mic2 className="w-5 h-5" />} title="Belum ada talent" description="Tambahkan pengisi acara beserta kontak manajemennya." />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {talents.map((t) => (
              <Card key={t.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-text-muted">{t.category}</p>
                    <h2 className="mt-0.5 text-base font-semibold">{t.name}</h2>
                  </div>
                  {canManage ? (
                    <select
                      value={t.contractStatus}
                      onChange={(e) => setContract(t, e.target.value)}
                      className="input h-8 w-auto text-xs"
                      aria-label={`Status kontrak ${t.name}`}
                    >
                      {Object.entries(CONTRACT).map(([v, c]) => (
                        <option key={v} value={v}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Badge tone={CONTRACT[t.contractStatus]?.tone}>{CONTRACT[t.contractStatus]?.label || t.contractStatus}</Badge>
                  )}
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <dt className="text-xs text-text-muted">Manajemen</dt>
                    <dd className="mt-0.5">{t.managementName || '—'}</dd>
                    {t.managementContact && (
                      <dd className="mt-0.5 flex items-center gap-1 text-xs text-text-muted">
                        <Phone className="w-3 h-3" />
                        {t.managementContact}
                      </dd>
                    )}
                    {t.managementEmail && (
                      <dd className="mt-0.5 flex items-center gap-1 text-xs text-text-muted truncate">
                        <Mail className="w-3 h-3" />
                        {t.managementEmail}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-xs text-text-muted">Fee</dt>
                    <dd className="mt-0.5 tabular-nums">{t.fee ? formatRupiah(t.fee) : '—'}</dd>
                  </div>
                </dl>

                {t.riderNotes && (
                  <div className="mt-4">
                    <p className="text-xs text-text-muted">Rider teknis</p>
                    <p className="mt-1 text-[13px] whitespace-pre-line">{t.riderNotes}</p>
                  </div>
                )}

                <div className="mt-4 border-t border-border pt-3">
                  <p className="text-xs text-text-muted">Jadwal tampil</p>
                  {t.shows.length === 0 ? (
                    <p className="mt-1 text-[13px] text-text-subtle">Belum dijadwalkan.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[13px]">
                      {t.shows.map((s) => (
                        <li key={s.id} className="flex flex-wrap gap-x-2">
                          <span className="tabular-nums">
                            {formatDate(s.startsAt)}, {time(s.startsAt)}–{time(s.endsAt)}
                          </span>
                          <span className="text-text-muted">{s.stageName}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-4 border-t border-border pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-text-muted">Komunikasi terakhir</p>
                    <button type="button" onClick={() => setCommFor(t.id)} className="text-[12px] font-medium text-accent hover:underline">
                      {t.communications.length > 0 ? `Lihat ${t.communications.length}` : canManage ? 'Catat' : ''}
                    </button>
                  </div>
                  {t.communications[0] ? (
                    <p className="mt-1 line-clamp-2 text-[13px]">
                      <span className="text-text-muted">{CHANNELS[t.communications[0].channel]?.label} · {formatDate(t.communications[0].occurredAt)}:</span>{' '}
                      {t.communications[0].summary}
                    </p>
                  ) : (
                    <p className="mt-1 text-[13px] text-text-subtle">Belum ada catatan.</p>
                  )}
                </div>

                {canManage && (
                  <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                    <Button
                      size="sm"
                      icon={<CalendarPlus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setShowForm({ stageName: t.shows[0]?.stageName || '', startsAt: '', endsAt: '' });
                        setError(null);
                        setShowFor(t);
                      }}
                    >
                      Jadwalkan
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Hapus ${t.name}`} onClick={() => remove(t)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : rundown.length === 0 ? (
        <Card>
          <EmptyState title="Belum ada jadwal tampil" description="Jadwalkan penampilan dari kartu talent." />
        </Card>
      ) : (
        <div className="space-y-4">
          {rundown.map(([day, shows]) => (
            <Card key={day} className="overflow-hidden">
              <p className="border-b border-border bg-surface-muted px-4 py-2 text-[13px] font-medium">{day}</p>
              <ul className="divide-y divide-border-subtle">
                {shows.map((s) => (
                  <li key={s.id} className="grid grid-cols-[110px_1fr] gap-4 px-4 py-3 sm:grid-cols-[130px_1fr_200px]">
                    <span className="font-mono text-[13px] tabular-nums">
                      {time(s.startsAt)}–{time(s.endsAt)}
                    </span>
                    <span className="font-medium">{s.talent}</span>
                    <span className="col-start-2 text-[13px] text-text-muted sm:col-start-auto">{s.stageName}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={talentOpen}
        onClose={() => setTalentOpen(false)}
        title="Tambah talent"
        size="lg"
        footer={
          <>
            <Button onClick={() => setTalentOpen(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="talent-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="talent-form" onSubmit={submitTalent} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama talent" required>
            {(id) => (
              <input id={id} value={talentForm.name} onChange={(e) => setTalentForm({ ...talentForm, name: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Kategori">
            {(id) => (
              <select id={id} value={talentForm.category} onChange={(e) => setTalentForm({ ...talentForm, category: e.target.value })} className="input">
                {['Musik', 'DJ', 'MC / Host', 'Komedi', 'Tari', 'Pembicara', 'Lainnya'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Nama manajemen">
            {(id) => (
              <input id={id} value={talentForm.managementName} onChange={(e) => setTalentForm({ ...talentForm, managementName: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Kontak manajemen">
            {(id) => (
              <input id={id} type="tel" value={talentForm.managementContact} onChange={(e) => setTalentForm({ ...talentForm, managementContact: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Email manajemen">
            {(id) => (
              <input id={id} type="email" value={talentForm.managementEmail} onChange={(e) => setTalentForm({ ...talentForm, managementEmail: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Fee (Rp)">
            {(id) => (
              <input id={id} type="number" min={0} value={talentForm.fee} onChange={(e) => setTalentForm({ ...talentForm, fee: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Rider teknis" className="sm:col-span-2">
            {(id) => (
              <textarea
                id={id}
                rows={3}
                value={talentForm.riderNotes}
                onChange={(e) => setTalentForm({ ...talentForm, riderNotes: e.target.value })}
                className="input"
                placeholder="Kebutuhan sound, alat musik, konsumsi backstage"
              />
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
        open={!!showFor}
        onClose={() => setShowFor(null)}
        title="Jadwalkan penampilan"
        description={showFor?.name}
        footer={
          <>
            <Button onClick={() => setShowFor(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="show-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="show-form" onSubmit={submitShow} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Panggung" required className="sm:col-span-2">
            {(id) => (
              <input
                id={id}
                value={showForm.stageName}
                onChange={(e) => setShowForm({ ...showForm, stageName: e.target.value })}
                className="input"
                placeholder="Panggung utama"
                autoFocus
              />
            )}
          </Field>
          <Field label="Mulai" required>
            {(id) => (
              <input id={id} type="datetime-local" value={showForm.startsAt} onChange={(e) => setShowForm({ ...showForm, startsAt: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="Selesai" required>
            {(id) => (
              <input id={id} type="datetime-local" value={showForm.endsAt} onChange={(e) => setShowForm({ ...showForm, endsAt: e.target.value })} className="input" />
            )}
          </Field>
          {error && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      </Modal>
      <TalentCommLog
        open={!!commTalent}
        onClose={() => setCommFor(null)}
        talent={commTalent}
        qs={qs}
        canWrite={canManage}
        onAdded={() => router.refresh()}
      />
    </div>
  );
}
