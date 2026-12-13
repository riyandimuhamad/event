'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, ShieldCheck, Pencil, Trash2, Mail, Phone } from 'lucide-react';
import { Actor } from '@eventops/shared';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SearchInput,
  apiRequest,
} from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface CommitteeMemberData {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  confirmed: boolean;
  divisionId: string;
  division: { id: string; name: string; code: string };
}

interface DivisionOption {
  id: string;
  name: string;
  code: string;
}

interface CommitteeClientProps {
  initialCommittee: CommitteeMemberData[];
  divisions: DivisionOption[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

type FormState = { fullName: string; divisionId: string; position: string; email: string; phone: string };

function maskContact(value: string) {
  if (value.includes('@')) {
    const [u, d] = value.split('@');
    return `${u.slice(0, 2)}•••@${d}`;
  }
  return `${value.slice(0, 4)}••••${value.slice(-2)}`;
}

export function CommitteeClient({ initialCommittee, divisions, actor, orgSlug, eventId }: CommitteeClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; member: CommitteeMemberData } | null>(null);
  const [form, setForm] = useState<FormState>({ fullName: '', divisionId: '', position: '', email: '', phone: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage =
    actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER' || actor.eventRole === 'DIVISION_HEAD';
  const canSeeContacts = canManage;
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;

  // Division heads may only manage members of their own division (RBAC).
  const editableDivisions =
    actor.eventRole === 'DIVISION_HEAD' ? divisions.filter((d) => d.id === actor.divisionId) : divisions;
  const canEditMember = (m: CommitteeMemberData) =>
    canManage && (actor.eventRole !== 'DIVISION_HEAD' || m.divisionId === actor.divisionId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialCommittee.filter((m) => {
      if (divisionFilter !== 'all' && m.divisionId !== divisionFilter) return false;
      if (!q) return true;
      return m.fullName.toLowerCase().includes(q) || (m.position || '').toLowerCase().includes(q);
    });
  }, [initialCommittee, search, divisionFilter]);

  const openCreate = () => {
    setForm({ fullName: '', divisionId: editableDivisions[0]?.id || '', position: '', email: '', phone: '' });
    setError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (m: CommitteeMemberData) => {
    setForm({
      fullName: m.fullName,
      divisionId: m.divisionId,
      position: m.position || '',
      email: m.email || '',
      phone: m.phone || '',
    });
    setError(null);
    setModal({ mode: 'edit', member: m });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.fullName.trim()) return setError('Nama lengkap wajib diisi');
    if (!form.divisionId) return setError('Pilih divisi');
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Format email tidak valid');

    const body = {
      fullName: form.fullName.trim(),
      divisionId: form.divisionId,
      position: form.position.trim() || 'Staf Divisi',
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
    };

    setSaving(true);
    try {
      if (modal?.mode === 'edit') {
        await apiRequest(`/api/v1/committee/${modal.member.id}?${qs}`, { method: 'PATCH', body: JSON.stringify(body) });
        toast.success('Data panitia diperbarui');
      } else {
        await apiRequest(`/api/v1/committee?${qs}`, {
          method: 'POST',
          body: JSON.stringify({ ...body, email: body.email || undefined, phone: body.phone || undefined }),
        });
        toast.success('Panitia ditambahkan', body.fullName);
      }
      setModal(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (m: CommitteeMemberData) => {
    const ok = await toast.confirm({
      title: `Hapus ${m.fullName}?`,
      message: `${m.fullName} akan dikeluarkan dari ${m.division.name}.`,
      confirmLabel: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/committee/${m.id}?${qs}`, { method: 'DELETE' });
      toast.success('Panitia dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panitia"
        description={`${initialCommittee.length} panitia resmi di ${divisions.length} divisi.`}
        actions={
          canManage &&
          editableDivisions.length > 0 && (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Tambah panitia
            </Button>
          )
        }
      />

      {divisions.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ShieldCheck className="w-5 h-5" />}
            title="Buat divisi terlebih dahulu"
            description="Setiap panitia terikat ke satu divisi. Susun divisi di halaman Divisi."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row">
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama atau jabatan" className="sm:max-w-xs flex-1" />
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="input sm:w-56"
              aria-label="Filter divisi"
            >
              <option value="all">Semua divisi</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title={initialCommittee.length === 0 ? 'Belum ada panitia' : 'Tidak ada yang cocok'}
              description={
                initialCommittee.length === 0
                  ? 'Tambahkan panitia inti untuk setiap divisi.'
                  : 'Coba ubah kata kunci atau filter divisi.'
              }
            />
          ) : (
            <>
            <ul className="divide-y divide-border-subtle md:hidden">
              {filtered.map((m) => (
                <li key={m.id} className="flex items-start gap-3 px-4 py-3.5">
                  <Avatar name={m.fullName} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text">{m.fullName}</p>
                        <p className="truncate text-xs text-text-muted">
                          {m.position || 'Staf divisi'} · {m.division.name}
                        </p>
                      </div>
                      {m.confirmed ? <Badge tone="success">Terkonfirmasi</Badge> : <Badge tone="warning">Belum</Badge>}
                    </div>
                    {(m.phone || m.email) && (
                      <p className="mt-1.5 truncate text-xs text-text-muted">
                        {[m.phone, m.email].filter(Boolean).map((c) => (canSeeContacts ? c : maskContact(c as string))).join(' · ')}
                      </p>
                    )}
                    {canManage && canEditMember(m) && (
                      <div className="-ml-2.5 mt-1 flex gap-1">
                        <Button variant="ghost" size="sm" icon={<Pencil className="w-3.5 h-3.5" />} onClick={() => openEdit(m)}>
                          Ubah
                        </Button>
                        <Button variant="ghost" size="sm" icon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => remove(m)}>
                          Hapus
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Divisi</th>
                    <th>Kontak</th>
                    <th>Status</th>
                    {canManage && <th className="w-24" />}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr key={m.id}>
                      <td className="min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.fullName} size={30} />
                          <div className="min-w-0">
                            <p className="font-medium truncate">{m.fullName}</p>
                            <p className="text-xs text-text-muted truncate">{m.position || 'Staf divisi'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">{m.division.name}</td>
                      <td className="text-[13px] text-text-muted">
                        {!m.email && !m.phone ? (
                          '—'
                        ) : (
                          <div className="space-y-0.5">
                            {m.phone && (
                              <p className="flex items-center gap-1.5 whitespace-nowrap">
                                <Phone className="w-3 h-3" />
                                {canSeeContacts ? m.phone : maskContact(m.phone)}
                              </p>
                            )}
                            {m.email && (
                              <p className="flex items-center gap-1.5 whitespace-nowrap">
                                <Mail className="w-3 h-3" />
                                {canSeeContacts ? m.email : maskContact(m.email)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        {m.confirmed ? <Badge tone="success">Terkonfirmasi</Badge> : <Badge tone="warning">Belum konfirmasi</Badge>}
                      </td>
                      {canManage && (
                        <td>
                          {canEditMember(m) && (
                            <div className="flex justify-end gap-1">
                              <Button variant="ghost" size="sm" aria-label={`Ubah ${m.fullName}`} onClick={() => openEdit(m)}>
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" aria-label={`Hapus ${m.fullName}`} onClick={() => remove(m)}>
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </Card>
      )}

      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Ubah panitia' : 'Tambah panitia'}
        footer={
          <>
            <Button onClick={() => setModal(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="committee-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="committee-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Nama lengkap" required className="sm:col-span-2">
            {(id) => (
              <input id={id} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" autoFocus />
            )}
          </Field>
          <Field label="Divisi" required>
            {(id) => (
              <select id={id} value={form.divisionId} onChange={(e) => setForm({ ...form, divisionId: e.target.value })} className="input">
                {editableDivisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Jabatan">
            {(id) => (
              <input
                id={id}
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                className="input"
                placeholder="Staf divisi"
              />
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
