'use client';

import React, { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus,
  FileSpreadsheet,
  HeartHandshake,
  Pencil,
  Trash2,
  IdCard,
  Check,
  X,
  Clock,
  CalendarClock,
  Download,
} from 'lucide-react';
import { Actor } from '@eventops/shared';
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
  Progress,
  apiRequest,
  formatDate,
} from '@/components/ui/kit';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { formatTime } from '@/lib/format';
import { VolunteerIdCard } from './volunteer-id-card';
import { VolunteerImportModal } from './volunteer-import-modal';
import { RegistrationPanel } from './registration-panel';
import { buttonClass } from '@/components/ui/button-class';

interface VolunteerData {
  id: string;
  code: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  shirtSize: string | null;
  registrationStatus: string;
  notes?: string | null;
  divisionId: string | null;
  division: { id: string; name: string; code: string } | null;
  shifts: Array<{
    id: string;
    status: string;
    checkedInAt: string | null;
    shift: { id: string; name: string; startsAt: string; endsAt: string };
  }>;
}

interface ShiftData {
  id: string;
  name: string;
  divisionId: string;
  divisionName?: string;
  startsAt: string;
  endsAt: string;
  capacity?: number | null;
  assigned?: number;
}

interface VolunteersClientProps {
  initialVolunteers: VolunteerData[];
  divisions: Array<{ id: string; name: string; code: string }>;
  availableShifts?: ShiftData[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
  eventName?: string;
  registration?: { open: boolean; note: string | null } | null;
  canExport?: boolean;
}

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const PAGE_SIZE = 50;

type VolForm = {
  fullName: string;
  divisionId: string;
  shirtSize: string;
  email: string;
  phone: string;
  shiftId: string;
  registrationStatus: string;
};

function shiftTime(s: { startsAt: string; endsAt: string }) {
  const t = (d: string) =>
    new Date(d).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
  return `${formatDate(s.startsAt)}, ${t(s.startsAt)}–${t(s.endsAt)}`;
}

export function VolunteersClient({
  initialVolunteers,
  divisions,
  availableShifts = [],
  actor,
  orgSlug,
  eventId,
  eventName = 'Event',
  registration = null,
  canExport = false,
}: VolunteersClientProps) {
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;

  const [tab, setTab] = useState<'list' | 'shifts'>('list');
  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const searchParams = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'all');
  const [presenceFilter, setPresenceFilter] = useState<'all' | 'in' | 'out'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; vol: VolunteerData } | null>(null);
  const [form, setForm] = useState<VolForm>({
    fullName: '',
    divisionId: '',
    shirtSize: 'L',
    email: '',
    phone: '',
    shiftId: '',
    registrationStatus: 'APPROVED',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [idCardVol, setIdCardVol] = useState<VolunteerData | null>(null);

  const [shiftModal, setShiftModal] = useState(false);
  const [shiftForm, setShiftForm] = useState({ name: '', divisionId: '', startsAt: '', endsAt: '', capacity: '' });
  const [shiftError, setShiftError] = useState<string | null>(null);

  const canManage =
    actor.orgRole === 'OWNER' ||
    actor.eventRole === 'EVENT_MANAGER' ||
    actor.eventRole === 'DIVISION_HEAD' ||
    actor.eventRole === 'COMMITTEE';
  const canApprove = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER' || actor.eventRole === 'DIVISION_HEAD';
  const canApproveVol = (v: VolunteerData) =>
    canApprove && (actor.eventRole !== 'DIVISION_HEAD' || v.divisionId === actor.divisionId);

  const volunteers = initialVolunteers;
  const isCheckedIn = (v: VolunteerData) => v.shifts.some((s) => s.checkedInAt);

  const stats = useMemo(
    () => ({
      total: volunteers.length,
      approved: volunteers.filter((v) => v.registrationStatus === 'APPROVED').length,
      pending: volunteers.filter((v) => v.registrationStatus === 'PENDING').length,
      checkedIn: volunteers.filter(isCheckedIn).length,
    }),
    [volunteers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return volunteers.filter((v) => {
      if (divisionFilter !== 'all' && (v.divisionId || 'none') !== divisionFilter) return false;
      if (statusFilter !== 'all' && v.registrationStatus !== statusFilter) return false;
      if (presenceFilter === 'in' && !isCheckedIn(v)) return false;
      if (presenceFilter === 'out' && isCheckedIn(v)) return false;
      if (!q) return true;
      return (
        v.fullName.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        (v.email || '').toLowerCase().includes(q)
      );
    });
  }, [volunteers, search, divisionFilter, statusFilter, presenceFilter]);

  const shiftOptions = (divisionId: string) =>
    availableShifts.filter((s) => !divisionId || s.divisionId === divisionId);

  /* ---------------------------------------------------------- volunteers */

  const openCreate = () => {
    setForm({
      fullName: '',
      divisionId: actor.eventRole === 'DIVISION_HEAD' ? actor.divisionId || '' : divisions[0]?.id || '',
      shirtSize: 'L',
      email: '',
      phone: '',
      shiftId: '',
      registrationStatus: 'APPROVED',
    });
    setFormError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (v: VolunteerData) => {
    setForm({
      fullName: v.fullName,
      divisionId: v.divisionId || '',
      shirtSize: v.shirtSize || 'L',
      email: v.email || '',
      phone: v.phone || '',
      shiftId: v.shifts[0]?.shift.id || '',
      registrationStatus: v.registrationStatus,
    });
    setFormError(null);
    setModal({ mode: 'edit', vol: v });
  };

  const submitVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.fullName.trim()) return setFormError('Nama lengkap wajib diisi');
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setFormError('Format email tidak valid');

    setSaving(true);
    try {
      if (modal?.mode === 'edit') {
        await apiRequest(`/api/v1/volunteers/${modal.vol.id}?${qs}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            divisionId: form.divisionId || null,
            shirtSize: form.shirtSize,
            email: form.email.trim() || null,
            phone: form.phone.trim() || null,
            registrationStatus: form.registrationStatus,
            shiftId: form.shiftId || null,
          }),
        });
        toast.success('Data volunteer diperbarui');
      } else {
        await apiRequest(`/api/v1/volunteers?${qs}`, {
          method: 'POST',
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            divisionId: form.divisionId || undefined,
            shirtSize: form.shirtSize,
            email: form.email.trim() || undefined,
            phone: form.phone.trim() || undefined,
            registrationStatus: 'APPROVED',
            shiftId: form.shiftId || undefined,
          }),
        });
        toast.success('Volunteer ditambahkan', form.fullName);
      }
      setModal(null);
      router.refresh();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (v: VolunteerData, status: 'APPROVED' | 'REJECTED') => {
    setBusyId(v.id);
    try {
      await apiRequest(`/api/v1/volunteers/${v.id}/status?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      toast.success(status === 'APPROVED' ? `${v.fullName} diterima` : `${v.fullName} ditolak`);
      router.refresh();
    } catch (err) {
      toast.error('Gagal mengubah status', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (v: VolunteerData) => {
    const ok = await toast.confirm({
      title: `Hapus ${v.fullName}?`,
      message: `Kode ${v.code} tidak akan dipakai ulang.`,
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/volunteers/${v.id}?${qs}`, { method: 'DELETE' });
      toast.success('Volunteer dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus', (err as Error).message);
    }
  };

  /* -------------------------------------------------------------- shifts */

  const openShiftCreate = () => {
    setShiftForm({ name: '', divisionId: divisions[0]?.id || '', startsAt: '', endsAt: '', capacity: '' });
    setShiftError(null);
    setShiftModal(true);
  };

  const submitShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setShiftError(null);
    if (!shiftForm.name.trim()) return setShiftError('Nama shift wajib diisi');
    if (!shiftForm.startsAt || !shiftForm.endsAt) return setShiftError('Waktu mulai dan selesai wajib diisi');
    if (new Date(shiftForm.endsAt) <= new Date(shiftForm.startsAt))
      return setShiftError('Waktu selesai harus setelah waktu mulai');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/shifts?${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          name: shiftForm.name.trim(),
          divisionId: shiftForm.divisionId || undefined,
          startsAt: new Date(shiftForm.startsAt).toISOString(),
          endsAt: new Date(shiftForm.endsAt).toISOString(),
          capacity: shiftForm.capacity ? Number(shiftForm.capacity) : undefined,
        }),
      });
      toast.success('Shift dibuat');
      setShiftModal(false);
      router.refresh();
    } catch (err) {
      setShiftError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const removeShift = async (s: ShiftData) => {
    const ok = await toast.confirm({
      title: `Hapus ${s.name}?`,
      message: s.assigned ? `${s.assigned} volunteer akan dilepas dari shift ini.` : undefined,
      confirmLabel: 'Hapus shift',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/shifts/${s.id}?${qs}`, { method: 'DELETE' });
      toast.success('Shift dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus shift', (err as Error).message);
    }
  };

  /* -------------------------------------------------------------- render */

  const renderShift = (v: (typeof filtered)[number]) => {
    const vs = v.shifts[0];
    return (
      vs ? (
        <>
          <p className="text-[13px]">{vs.shift.name}</p>
          {vs.checkedInAt ? (
            <p className="text-xs text-success">
              Check-in{' '}
              {formatTime(vs.checkedInAt)}
            </p>
          ) : (
            <p className="text-xs text-text-muted">Belum check-in</p>
          )}
        </>
      ) : (
        <span className="text-xs text-text-subtle">Belum ada shift</span>
      )
    );
  };

  const renderActions = (v: (typeof filtered)[number]) => (
    <div className="flex items-center justify-end gap-1">
      {v.registrationStatus === 'PENDING' && canApproveVol(v) && (
        <>
          <Button
            size="sm"
            variant="secondary"
            icon={<Check className="w-3.5 h-3.5 text-success" />}
            loading={busyId === v.id}
            onClick={() => setStatus(v, 'APPROVED')}
          >
            Terima
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Tolak ${v.fullName}`}
            disabled={busyId === v.id}
            onClick={() => setStatus(v, 'REJECTED')}
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </>
      )}
      {v.registrationStatus === 'APPROVED' && (
        <Button size="sm" variant="ghost" aria-label={`ID card ${v.fullName}`} onClick={() => setIdCardVol(v)}>
          <IdCard className="w-3.5 h-3.5" />
        </Button>
      )}
      {canManage && (
        <>
          <Button size="sm" variant="ghost" aria-label={`Ubah ${v.fullName}`} onClick={() => openEdit(v)}>
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Hapus ${v.fullName}`} onClick={() => remove(v)}>
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteer"
        description="Pendaftaran, seleksi, penempatan divisi, dan shift kerja."
        actions={
          (canManage || canExport) && (
            <>
              {tab === 'list' ? (
                <>
                  {canExport && volunteers.length > 0 && (
                    <a href={`/api/v1/events/${eventId}/export?type=volunteers&orgSlug=${orgSlug}`} className={buttonClass('secondary', 'md')}>
                      <Download className="w-4 h-4" /> Ekspor
                    </a>
                  )}
                  {canManage && (
                  <>
                  <Button icon={<FileSpreadsheet className="w-4 h-4" />} onClick={() => setImportOpen(true)}>
                    Impor CSV
                  </Button>
                  <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
                    Tambah volunteer
                  </Button>
                  </>
                  )}
                </>
              ) : canManage && (
                <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openShiftCreate} disabled={divisions.length === 0}>
                  Buat shift
                </Button>
              )}
            </>
          )
        }
      />

      <MetricGrid>
        <StatCard label="Terdaftar" value={stats.total} />
        <StatCard label="Diterima" value={stats.approved} tone="success" />
        <StatCard label="Menunggu seleksi" value={stats.pending} tone={stats.pending > 0 ? 'warning' : 'neutral'} />
        <StatCard label="Sudah check-in" value={stats.checkedIn} />
      </MetricGrid>

      {registration && (
        <RegistrationPanel orgSlug={orgSlug} eventId={eventId} initialOpen={registration.open} initialNote={registration.note} />
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'list', label: 'Daftar volunteer', count: volunteers.length },
          { value: 'shifts', label: 'Shift', count: availableShifts.length },
        ]}
      />

      {tab === 'list' ? (
        <Card className="overflow-hidden">
          <div className="grid gap-2 border-b border-border p-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_170px_170px]">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setLimit(PAGE_SIZE); }} placeholder="Cari nama, kode, atau email" />
            <select value={divisionFilter} onChange={(e) => setDivisionFilter(e.target.value)} className="input" aria-label="Filter divisi">
              <option value="all">Semua divisi</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              <option value="none">Tanpa divisi</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input" aria-label="Filter status">
              <option value="all">Semua status</option>
              <option value="PENDING">Menunggu seleksi</option>
              <option value="APPROVED">Diterima</option>
              <option value="REJECTED">Ditolak</option>
            </select>
            <select
              value={presenceFilter}
              onChange={(e) => setPresenceFilter(e.target.value as 'all' | 'in' | 'out')}
              className="input"
              aria-label="Filter kehadiran"
            >
              <option value="all">Semua kehadiran</option>
              <option value="in">Sudah check-in</option>
              <option value="out">Belum check-in</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="w-5 h-5" />}
              title={volunteers.length === 0 ? 'Belum ada volunteer' : 'Tidak ada yang cocok'}
              description={
                volunteers.length === 0
                  ? 'Tambahkan volunteer pertama atau impor dari spreadsheet Google Form.'
                  : 'Coba ubah kata kunci atau filter.'
              }
              action={
                volunteers.length === 0 &&
                canManage && (
                  <Button icon={<FileSpreadsheet className="w-4 h-4" />} onClick={() => setImportOpen(true)}>
                    Impor CSV
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Volunteer</th>
                      <th>Divisi</th>
                      <th>Shift</th>
                      <th className="text-center">Kaos</th>
                      <th>Status</th>
                      <th className="text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, limit).map((v) => (
                      <tr key={v.id}>
                        <td className="min-w-[200px]">
                          <p className="font-medium">{v.fullName}</p>
                          <p className="text-xs text-text-muted">
                            <span className="font-mono">{v.code}</span>
                            {v.phone && <span> · {v.phone}</span>}
                          </p>
                          {v.registrationStatus === 'PENDING' && v.notes && (
                            <p className="mt-1 max-w-[320px] text-xs italic text-text-muted line-clamp-2" title={v.notes}>{v.notes}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-text-muted">{v.division?.name || '—'}</td>
                        <td className="min-w-[160px]">{renderShift(v)}</td>
                        <td className="text-center font-mono text-xs">{v.shirtSize || '—'}</td>
                        <td>
                          <StatusBadge status={v.registrationStatus} context="volunteer" />
                        </td>
                        <td>{renderActions(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-border-subtle md:hidden">
                {filtered.slice(0, limit).map((v) => (
                  <li key={v.id} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text">{v.fullName}</p>
                        <p className="text-xs text-text-muted">
                          <span className="font-mono">{v.code}</span>
                          {v.division?.name && <span> · {v.division.name}</span>}
                          {v.shirtSize && <span> · Kaos {v.shirtSize}</span>}
                        </p>
                        {v.registrationStatus === 'PENDING' && v.notes && (
                          <p className="mt-1 text-xs italic text-text-muted line-clamp-2">{v.notes}</p>
                        )}
                      </div>
                      <StatusBadge status={v.registrationStatus} context="volunteer" />
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-3">
                      <div className="min-w-0">{renderShift(v)}</div>
                      {renderActions(v)}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-[13px] text-text-muted">
                <span>
                  Menampilkan {Math.min(limit, filtered.length)} dari {filtered.length}
                </span>
                {limit < filtered.length && (
                  <Button size="sm" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                    Muat lagi
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {availableShifts.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="w-5 h-5" />}
              title="Belum ada shift"
              description={
                divisions.length === 0
                  ? 'Buat divisi terlebih dahulu, lalu susun shift kerja per divisi.'
                  : 'Buat shift kerja, lalu tempatkan volunteer ke shift lewat tombol ubah.'
              }
              action={
                canManage &&
                divisions.length > 0 && (
                  <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openShiftCreate}>
                    Buat shift
                  </Button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Shift</th>
                    <th>Divisi</th>
                    <th>Waktu</th>
                    <th className="w-48">Terisi</th>
                    {canManage && <th className="w-16" />}
                  </tr>
                </thead>
                <tbody>
                  {availableShifts.map((s) => {
                    const assigned = s.assigned || 0;
                    return (
                      <tr key={s.id}>
                        <td className="font-medium">{s.name}</td>
                        <td className="text-text-muted">{s.divisionName || '—'}</td>
                        <td className="whitespace-nowrap text-text-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            {shiftTime(s)}
                          </span>
                        </td>
                        <td>
                          {s.capacity ? (
                            <div className="flex items-center gap-2">
                              <Progress value={(assigned / s.capacity) * 100} tone={assigned > s.capacity ? 'danger' : 'accent'} />
                              <span className="text-xs tabular-nums whitespace-nowrap">
                                {assigned}/{s.capacity}
                              </span>
                            </div>
                          ) : (
                            <Badge>{assigned} orang</Badge>
                          )}
                        </td>
                        {canManage && (
                          <td className="text-right">
                            <Button size="sm" variant="ghost" aria-label={`Hapus ${s.name}`} onClick={() => removeShift(s)}>
                              <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* Volunteer form */}
      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? `Ubah ${modal.vol.code}` : 'Tambah volunteer'}
        footer={
          <>
            <Button onClick={() => setModal(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="volunteer-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="volunteer-form" onSubmit={submitVolunteer} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama lengkap" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Divisi">
            {(id) => (
              <select
                id={id}
                value={form.divisionId}
                onChange={(e) => setForm({ ...form, divisionId: e.target.value, shiftId: '' })}
                className="input"
              >
                <option value="">Tanpa divisi</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Shift">
            {(id) => (
              <select id={id} value={form.shiftId} onChange={(e) => setForm({ ...form, shiftId: e.target.value })} className="input">
                <option value="">Belum ditempatkan</option>
                {shiftOptions(form.divisionId).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Email">
            {(id) => (
              <input id={id} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
            )}
          </Field>
          <Field label="No. WhatsApp">
            {(id) => (
              <input
                id={id}
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="input"
                placeholder="08xxxxxxxxxx"
              />
            )}
          </Field>
          <Field label="Ukuran kaos">
            {(id) => (
              <select id={id} value={form.shirtSize} onChange={(e) => setForm({ ...form, shirtSize: e.target.value })} className="input">
                {SIZES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
          </Field>
          {modal?.mode === 'edit' && (
            <Field label="Status pendaftaran">
              {(id) => (
                <select
                  id={id}
                  value={form.registrationStatus}
                  onChange={(e) => setForm({ ...form, registrationStatus: e.target.value })}
                  className="input"
                  disabled={!canApproveVol(modal.vol)}
                >
                  <option value="PENDING">Menunggu seleksi</option>
                  <option value="APPROVED">Diterima</option>
                  <option value="REJECTED">Ditolak</option>
                  <option value="WITHDRAWN">Mengundurkan diri</option>
                </select>
              )}
            </Field>
          )}
          {formError && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {formError}
            </p>
          )}
        </form>
      </Modal>

      {/* Shift form */}
      <Modal
        open={shiftModal}
        onClose={() => setShiftModal(false)}
        title="Buat shift"
        footer={
          <>
            <Button onClick={() => setShiftModal(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="shift-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="shift-form" onSubmit={submitShift} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama shift" required className="sm:col-span-2">
            {(id) => (
              <input
                id={id}
                value={shiftForm.name}
                onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                className="input"
                placeholder="Shift pagi hari 1"
                autoFocus
              />
            )}
          </Field>
          <Field label="Divisi">
            {(id) => (
              <select
                id={id}
                value={shiftForm.divisionId}
                onChange={(e) => setShiftForm({ ...shiftForm, divisionId: e.target.value })}
                className="input"
              >
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Kapasitas" hint="Kosongkan bila tidak dibatasi">
            {(id) => (
              <input
                id={id}
                type="number"
                min={1}
                value={shiftForm.capacity}
                onChange={(e) => setShiftForm({ ...shiftForm, capacity: e.target.value })}
                className="input"
              />
            )}
          </Field>
          <Field label="Mulai" required>
            {(id) => (
              <input
                id={id}
                type="datetime-local"
                value={shiftForm.startsAt}
                onChange={(e) => setShiftForm({ ...shiftForm, startsAt: e.target.value })}
                className="input"
              />
            )}
          </Field>
          <Field label="Selesai" required>
            {(id) => (
              <input
                id={id}
                type="datetime-local"
                value={shiftForm.endsAt}
                onChange={(e) => setShiftForm({ ...shiftForm, endsAt: e.target.value })}
                className="input"
              />
            )}
          </Field>
          {shiftError && (
            <p className="sm:col-span-2 rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
              {shiftError}
            </p>
          )}
        </form>
      </Modal>

      <VolunteerImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(n) => {
          toast.success(`${n} volunteer diimpor`);
          router.refresh();
        }}
        divisions={divisions}
        apiQuery={qs}
      />

      <VolunteerIdCard
        open={!!idCardVol}
        onClose={() => setIdCardVol(null)}
        eventName={eventName}
        volunteer={
          idCardVol && {
            code: idCardVol.code,
            fullName: idCardVol.fullName,
            divisionName: idCardVol.division?.name || null,
            shiftName: idCardVol.shifts[0]?.shift.name || null,
          }
        }
      />
    </div>
  );
}
