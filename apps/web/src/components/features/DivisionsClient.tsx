'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Network, Pencil, Trash2 } from 'lucide-react';
import { Actor } from '@eventops/shared';
import { Avatar, Button, Card, EmptyState, Field, Modal, PageHeader, apiRequest } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

interface DivisionData {
  id: string;
  name: string;
  code: string;
  description: string | null;
  headUserId: string | null;
  headUser: { id: string; fullName: string; email: string | null } | null;
  _count: {
    committeeMembers: number;
    volunteers: number;
    requisitionsFrom: number;
    requisitionsTo: number;
  };
}

interface UserOption {
  id: string;
  fullName: string;
  email: string | null;
}

interface DivisionsClientProps {
  initialDivisions: DivisionData[];
  users: UserOption[];
  actor: Actor;
  orgSlug: string;
  eventId: string;
}

const EMPTY = { name: '', code: '', description: '', headUserId: '' };

export function DivisionsClient({ initialDivisions, users, actor, orgSlug, eventId }: DivisionsClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; division: DivisionData } | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = actor.orgRole === 'OWNER' || actor.eventRole === 'EVENT_MANAGER';
  const divisions = initialDivisions;
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;

  const openCreate = () => {
    setForm(EMPTY);
    setError(null);
    setModal({ mode: 'create' });
  };

  const openEdit = (d: DivisionData) => {
    setForm({ name: d.name, code: d.code, description: d.description || '', headUserId: d.headUserId || '' });
    setError(null);
    setModal({ mode: 'edit', division: d });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) return setError('Nama divisi wajib diisi');
    if (modal?.mode === 'create' && !/^[A-Za-z]{2,6}$/.test(form.code.trim()))
      return setError('Kode divisi 2–6 huruf, misalnya LOG atau ACR');

    setSaving(true);
    try {
      if (modal?.mode === 'edit') {
        await apiRequest(`/api/v1/divisions/${modal.division.id}?${qs}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: form.name, description: form.description || null, headUserId: form.headUserId }),
        });
        toast.success('Divisi diperbarui');
      } else {
        await apiRequest(`/api/v1/divisions?${qs}`, {
          method: 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            code: form.code.trim(),
            description: form.description.trim() || undefined,
            headUserId: form.headUserId || undefined,
          }),
        });
        toast.success('Divisi ditambahkan');
      }
      setModal(null);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (d: DivisionData) => {
    const deps = d._count.committeeMembers + d._count.volunteers + d._count.requisitionsFrom + d._count.requisitionsTo;
    if (deps > 0) {
      toast.error(
        'Divisi belum bisa dihapus',
        `Masih ada ${d._count.committeeMembers} panitia, ${d._count.volunteers} volunteer, dan ${
          d._count.requisitionsFrom + d._count.requisitionsTo
        } kebutuhan terbuka. Pindahkan atau selesaikan dulu.`
      );
      return;
    }
    const ok = await toast.confirm({
      title: `Hapus divisi ${d.name}?`,
      message: 'Divisi akan dinonaktifkan dan tidak muncul lagi di daftar.',
      confirmLabel: 'Hapus divisi',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/divisions/${d.id}?${qs}`, { method: 'DELETE' });
      toast.success('Divisi dihapus');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menghapus divisi', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Divisi"
        description="Struktur tim event. Setiap divisi punya satu kepala yang menyetujui kebutuhan dan volunteer."
        actions={
          canManage && (
            <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
              Tambah divisi
            </Button>
          )
        }
      />

      <Card className="overflow-hidden">
        {divisions.length === 0 ? (
          <EmptyState
            icon={<Network className="w-5 h-5" />}
            title="Belum ada divisi"
            description="Contoh divisi: Acara, Logistik, Konsumsi, Humas. Tunjuk kepala divisi agar alur approval berjalan."
            action={
              canManage && (
                <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreate}>
                  Tambah divisi pertama
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Divisi</th>
                  <th>Kepala divisi</th>
                  <th className="text-right">Panitia</th>
                  <th className="text-right">Volunteer</th>
                  <th className="text-right">Kebutuhan terbuka</th>
                  {canManage && <th className="w-24" />}
                </tr>
              </thead>
              <tbody>
                {divisions.map((d) => (
                  <tr key={d.id}>
                    <td className="min-w-[220px]">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-text-muted">
                          {d.code}
                        </span>
                        <span className="font-medium">{d.name}</span>
                      </div>
                      {d.description && <p className="mt-0.5 text-xs text-text-muted line-clamp-1">{d.description}</p>}
                    </td>
                    <td>
                      {d.headUser ? (
                        <span className="flex items-center gap-2">
                          <Avatar name={d.headUser.fullName} size={24} />
                          <span className="whitespace-nowrap">{d.headUser.fullName}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-warning">Belum ditunjuk</span>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{d._count.committeeMembers}</td>
                    <td className="text-right tabular-nums">{d._count.volunteers}</td>
                    <td className="text-right tabular-nums">{d._count.requisitionsFrom + d._count.requisitionsTo}</td>
                    {canManage && (
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" aria-label={`Ubah ${d.name}`} onClick={() => openEdit(d)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="sm" aria-label={`Hapus ${d.name}`} onClick={() => remove(d)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Ubah divisi' : 'Tambah divisi'}
        footer={
          <>
            <Button onClick={() => setModal(null)}>Batal</Button>
            <Button variant="primary" type="submit" form="division-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="division-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]" noValidate>
          <Field label="Nama divisi" required>
            {(id) => (
              <input
                id={id}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input"
                placeholder="Logistik & Perlengkapan"
                autoFocus
              />
            )}
          </Field>
          <Field label="Kode" required hint={modal?.mode === 'edit' ? 'Tidak bisa diubah' : undefined}>
            {(id) => (
              <input
                id={id}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="input font-mono uppercase"
                placeholder="LOG"
                maxLength={6}
                disabled={modal?.mode === 'edit'}
              />
            )}
          </Field>
          <Field label="Kepala divisi" className="sm:col-span-2" hint="Dipilih dari anggota tim organisasi (tambahkan di Pengaturan › Tim). Kepala divisi menyetujui kebutuhan yang masuk ke divisinya.">
            {(id) => (
              <select
                id={id}
                value={form.headUserId}
                onChange={(e) => setForm({ ...form, headUserId: e.target.value })}
                className="input"
              >
                <option value="">Belum ditunjuk</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                    {u.email ? ` · ${u.email}` : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Deskripsi" className="sm:col-span-2">
            {(id) => (
              <textarea
                id={id}
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input"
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
