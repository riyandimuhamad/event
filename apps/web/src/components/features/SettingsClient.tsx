'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Copy, KeyRound, Trash2, UserPlus } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Modal,
  PageHeader,
  Tabs,
  apiRequest,
  cn,
  formatDate,
} from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER';
type Tab = 'organization' | 'team' | 'account';

export interface MemberRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: OrgRole;
  joinedAt: string;
  lastLoginAt: string | null;
}

const ROLE_OPTIONS: Array<{ value: OrgRole; label: string; hint: string }> = [
  { value: 'OWNER', label: 'Owner', hint: 'Akses penuh, termasuk mengelola Owner lain.' },
  { value: 'ADMIN', label: 'Admin', hint: 'Mengelola semua event dan anggota tim.' },
  {
    value: 'MEMBER',
    label: 'Anggota',
    hint: 'Akses mengikuti peran di event: kepala divisi, panitia, volunteer, atau mitra.',
  },
];
const ROLE_LABEL: Record<OrgRole, string> = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Anggota' };

interface Props {
  orgSlug: string;
  org: { name: string; description: string };
  canManage: boolean;
  isOwner: boolean;
  currentUserId: string;
  members: MemberRow[];
  me: { fullName: string; email: string; phone: string };
}

export function SettingsClient({ orgSlug, org, canManage, isOwner, currentUserId, members, me }: Props) {
  const params = useSearchParams();
  const requested = params.get('tab') as Tab | null;
  const initial: Tab = !canManage ? 'account' : requested && ['organization', 'team', 'account'].includes(requested) ? requested : 'organization';
  const [tab, setTab] = useState<Tab>(initial);

  const tabs: Array<{ value: Tab; label: string; count?: number }> = canManage
    ? [
        { value: 'organization', label: 'Organisasi' },
        { value: 'team', label: 'Tim', count: members.length },
        { value: 'account', label: 'Akun saya' },
      ]
    : [{ value: 'account', label: 'Akun saya' }];

  return (
    <div className="space-y-6">
      <PageHeader title="Pengaturan" />
      <Tabs value={tab} onChange={setTab} items={tabs} />
      {tab === 'organization' && canManage && <OrganizationSection orgSlug={orgSlug} org={org} />}
      {tab === 'team' && canManage && (
        <TeamSection orgSlug={orgSlug} members={members} isOwner={isOwner} currentUserId={currentUserId} />
      )}
      {tab === 'account' && <AccountSection me={me} />}
    </div>
  );
}

/* ------------------------------------------------------------ Organization */

function SettingsRow({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-4 border-b border-border-subtle px-5 py-5 last:border-b-0 md:grid-cols-[240px_1fr] md:gap-8">
      <div>
        <h3 className="text-[13.5px] font-medium text-text">{title}</h3>
        <p className="mt-1 text-[13px] text-text-muted">{description}</p>
      </div>
      <div className="max-w-lg">{children}</div>
    </div>
  );
}

function OrganizationSection({ orgSlug, org }: { orgSlug: string; org: Props['org'] }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(org.name);
  const [description, setDescription] = useState(org.description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = name !== org.name || description !== org.description;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) return setError('Nama organisasi minimal 2 karakter');
    setSaving(true);
    try {
      await apiRequest(`/api/v1/organizations/${orgSlug}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), description: description.trim() || null }),
      });
      toast.success('Organisasi diperbarui');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <form onSubmit={save}>
        <SettingsRow title="Profil organisasi" description="Nama ini tampil di navigasi, sertifikat, dan laporan.">
          <div className="space-y-4">
            <Field label="Nama organisasi" required error={error || undefined}>
              {(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />}
            </Field>
            <Field label="Deskripsi" hint="Opsional. Satu atau dua kalimat tentang EO Anda.">
              {(id) => (
                <textarea
                  id={id}
                  className="input min-h-[84px] py-2"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={500}
                />
              )}
            </Field>
          </div>
        </SettingsRow>
        <SettingsRow title="Alamat ruang kerja" description="Dipakai di URL. Tidak bisa diubah.">
          <p className="rounded-md border border-border bg-surface-muted px-3 py-2 font-mono text-[12.5px] text-text-muted">
            /{orgSlug}
          </p>
        </SettingsRow>
        <div className="flex justify-end border-t border-border bg-surface-muted/60 px-5 py-3">
          <Button type="submit" variant="primary" loading={saving} disabled={!dirty}>
            Simpan perubahan
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* -------------------------------------------------------------------- Team */

function TeamSection({
  orgSlug,
  members,
  isOwner,
  currentUserId,
}: {
  orgSlug: string;
  members: MemberRow[];
  isOwner: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const changeRole = async (m: MemberRow, role: OrgRole) => {
    setBusyId(m.id);
    try {
      await apiRequest(`/api/v1/organizations/${orgSlug}/members/${m.id}`, { method: 'PATCH', body: JSON.stringify({ role }) });
      toast.success('Peran diperbarui', `${m.fullName} sekarang ${ROLE_LABEL[role]}.`);
      router.refresh();
    } catch (err) {
      toast.error('Gagal mengubah peran', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (m: MemberRow) => {
    const ok = await toast.confirm({
      title: `Keluarkan ${m.fullName}?`,
      message: 'Akses ke organisasi ini dicabut. Akunnya tetap ada dan data yang pernah dibuat tidak terhapus.',
      confirmLabel: 'Keluarkan',
      tone: 'danger',
    });
    if (!ok) return;
    setBusyId(m.id);
    try {
      await apiRequest(`/api/v1/organizations/${orgSlug}/members/${m.id}`, { method: 'DELETE' });
      toast.success('Anggota dikeluarkan');
      router.refresh();
    } catch (err) {
      toast.error('Gagal mengeluarkan anggota', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const canEdit = (m: MemberRow) => m.userId !== currentUserId && (isOwner || m.role !== 'OWNER');
  const [issued, setIssued] = useState<{ fullName: string; email: string; temporaryPassword: string } | null>(null);

  const resetPassword = async (m: MemberRow) => {
    const ok = await toast.confirm({
      title: `Atur ulang kata sandi ${m.fullName}?`,
      message: 'Kata sandi lama langsung tidak berlaku. Anda akan mendapat kata sandi sementara untuk diberikan kepadanya.',
      confirmLabel: 'Atur ulang',
    });
    if (!ok) return;
    setBusyId(m.id);
    try {
      const res = await apiRequest<{ fullName: string; email: string; temporaryPassword: string }>(
        `/api/v1/organizations/${orgSlug}/members/${m.id}/reset-password`,
        { method: 'POST' }
      );
      setIssued(res);
    } catch (err) {
      toast.error('Gagal mengatur ulang', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Anggota tim"
        description="Orang yang bisa masuk ke organisasi ini. Peran di event (kepala divisi, panitia) diatur di masing-masing event."
        actions={
          <Button variant="primary" size="sm" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={() => setAdding(true)}>
            Tambah anggota
          </Button>
        }
      />

      <div className="hidden md:block">
        <table className="table-base">
          <thead>
            <tr>
              <th>Nama</th>
              <th className="w-44">Peran</th>
              <th className="w-40">Terakhir masuk</th>
              <th className="w-24" aria-label="Aksi" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>
                  <div className="flex items-center gap-3">
                    <Avatar name={m.fullName} size={30} />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text">
                        {m.fullName}
                        {m.userId === currentUserId && <span className="ml-1.5 text-[12px] font-normal text-text-subtle">(Anda)</span>}
                      </p>
                      <p className="truncate text-[12px] text-text-muted">{m.email}</p>
                    </div>
                  </div>
                </td>
                <td>
                  {canEdit(m) ? (
                    <select
                      className="input h-8 py-0 text-[13px]"
                      value={m.role}
                      disabled={busyId === m.id}
                      onChange={(e) => changeRole(m, e.target.value as OrgRole)}
                      aria-label={`Peran ${m.fullName}`}
                    >
                      {ROLE_OPTIONS.filter((r) => isOwner || r.value !== 'OWNER').map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Badge tone={m.role === 'OWNER' ? 'accent' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>
                  )}
                </td>
                <td className="text-text-muted">{m.lastLoginAt ? formatDate(m.lastLoginAt) : <span className="text-text-subtle">Belum pernah</span>}</td>
                <td className="text-right">
                  {canEdit(m) && (
                    <div className="flex justify-end gap-0.5">
                    <button
                      type="button"
                      onClick={() => resetPassword(m)}
                      disabled={busyId === m.id}
                      className="rounded-md p-1.5 text-text-subtle hover:bg-surface-muted hover:text-text"
                      aria-label={`Atur ulang kata sandi ${m.fullName}`}
                      title="Atur ulang kata sandi"
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(m)}
                      disabled={busyId === m.id}
                      className="rounded-md p-1.5 text-text-subtle hover:bg-danger-subtle hover:text-danger"
                      aria-label={`Keluarkan ${m.fullName}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-border-subtle md:hidden">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={m.fullName} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-text">{m.fullName}</p>
              <p className="truncate text-[12px] text-text-muted">{m.email}</p>
            </div>
            {canEdit(m) ? (
              <select
                className="input h-8 w-28 py-0 text-[13px]"
                value={m.role}
                disabled={busyId === m.id}
                onChange={(e) => changeRole(m, e.target.value as OrgRole)}
                aria-label={`Peran ${m.fullName}`}
              >
                {ROLE_OPTIONS.filter((r) => isOwner || r.value !== 'OWNER').map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            ) : (
              <Badge tone={m.role === 'OWNER' ? 'accent' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>
            )}
          </li>
        ))}
      </ul>

      <AddMemberModal open={adding} onClose={() => setAdding(false)} orgSlug={orgSlug} isOwner={isOwner} />
      {issued && (
        <CredentialsModal
          title="Kata sandi diatur ulang"
          credentials={issued}
          onClose={() => setIssued(null)}
        />
      )}
    </Card>
  );
}

function AddMemberModal({ open, onClose, orgSlug, isOwner }: { open: boolean; onClose: () => void; orgSlug: string; isOwner: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({ fullName: '', email: '', role: 'MEMBER' as OrgRole });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ fullName: string; email: string; temporaryPassword: string } | null>(null);

  const close = () => {
    setForm({ fullName: '', email: '', role: 'MEMBER' });
    setError(null);
    setCreated(null);
    onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ fullName: string; email: string; temporaryPassword: string | null }>(
        `/api/v1/organizations/${orgSlug}/members`,
        { method: 'POST', body: JSON.stringify(form) }
      );
      router.refresh();
      if (res.temporaryPassword) {
        setCreated({ fullName: res.fullName, email: res.email, temporaryPassword: res.temporaryPassword });
      } else {
        toast.success('Anggota ditambahkan', `${res.fullName} sudah punya akun dan bisa langsung masuk.`);
        close();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return <CredentialsModal title="Akun dibuat" credentials={created} onClose={close} />;
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Tambah anggota"
      description="Jika email belum terdaftar, akun baru dibuat dengan kata sandi sementara."
      footer={
        <>
          <Button onClick={close}>Batal</Button>
          <Button type="submit" form="add-member-form" variant="primary" loading={saving}>
            Tambah
          </Button>
        </>
      }
    >
      <form id="add-member-form" onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-md border border-danger/20 bg-danger-subtle px-3 py-2 text-[13px] text-danger">{error}</p>}
        <Field label="Nama lengkap" required>
          {(id) => (
            <input
              id={id}
              className="input"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              autoFocus
              required
            />
          )}
        </Field>
        <Field label="Email" required>
          {(id) => (
            <input
              id={id}
              type="email"
              className="input"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              required
            />
          )}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-text">Peran di organisasi</legend>
          <div className="space-y-2">
            {ROLE_OPTIONS.filter((r) => isOwner || r.value !== 'OWNER').map((r) => (
              <label
                key={r.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                  form.role === r.value ? 'border-accent/50 bg-accent-subtle/60' : 'border-border hover:bg-surface-muted'
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={form.role === r.value}
                  onChange={() => setForm((f) => ({ ...f, role: r.value }))}
                  className="mt-0.5 accent-[rgb(var(--accent))]"
                />
                <span>
                  <span className="block text-[13px] font-medium text-text">{r.label}</span>
                  <span className="block text-[12.5px] text-text-muted">{r.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function CredentialsModal({
  title,
  credentials,
  onClose,
}: {
  title: string;
  credentials: { fullName: string; email: string; temporaryPassword: string };
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard
      .writeText(
        `Email: ${credentials.email}\nKata sandi sementara: ${credentials.temporaryPassword}\nMasuk di: ${window.location.origin}/login`
      )
      .catch(() => undefined);
    setCopied(true);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={`Berikan detail masuk ini kepada ${credentials.fullName}. Kata sandi hanya ditampilkan sekali.`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Selesai
        </Button>
      }
    >
      <div className="rounded-lg border border-border bg-surface-muted p-4">
        <dl className="space-y-3 text-[13px]">
          <div>
            <dt className="text-text-muted">Email</dt>
            <dd className="mt-0.5 font-medium text-text">{credentials.email}</dd>
          </div>
          <div>
            <dt className="text-text-muted">Kata sandi sementara</dt>
            <dd className="mt-0.5 font-mono text-[15px] font-semibold tracking-wide text-text">{credentials.temporaryPassword}</dd>
          </div>
        </dl>
        <Button
          size="sm"
          className="mt-4"
          icon={copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          onClick={copy}
        >
          {copied ? 'Tersalin' : 'Salin detail masuk'}
        </Button>
      </div>
      <p className="mt-3 flex items-start gap-2 text-[12.5px] text-text-muted">
        <KeyRound className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
        Minta anggota mengganti kata sandi lewat menu Akun saya setelah masuk.
      </p>
    </Modal>
  );
}

/* ----------------------------------------------------------------- Account */

function AccountSection({ me }: { me: Props['me'] }) {
  const router = useRouter();
  const toast = useToast();
  const [profile, setProfile] = useState({ fullName: me.fullName, phone: me.phone });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await apiRequest('/api/v1/account', { method: 'PATCH', body: JSON.stringify(profile) });
      toast.success('Profil disimpan');
      router.refresh();
    } catch (err) {
      setProfileError((err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.newPassword.length < 8) return setPwError('Kata sandi baru minimal 8 karakter');
    if (pw.newPassword !== pw.confirm) return setPwError('Konfirmasi kata sandi tidak cocok');
    setSavingPw(true);
    try {
      await apiRequest('/api/v1/account/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
      });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Kata sandi diganti');
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <form onSubmit={saveProfile}>
          <SettingsRow title="Profil" description="Nama tampil di daftar tim, catatan aktivitas, dan sertifikat.">
            <div className="space-y-4">
              {profileError && <p className="text-[13px] text-danger">{profileError}</p>}
              <Field label="Nama lengkap" required>
                {(id) => (
                  <input
                    id={id}
                    className="input"
                    value={profile.fullName}
                    onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
                  />
                )}
              </Field>
              <Field label="Email" hint="Email dipakai untuk masuk dan menautkan data event. Hubungi pengelola untuk menggantinya.">
                {(id) => <input id={id} className="input bg-surface-muted text-text-muted" value={me.email} readOnly />}
              </Field>
              <Field label="Nomor WhatsApp">
                {(id) => (
                  <input
                    id={id}
                    className="input"
                    inputMode="tel"
                    placeholder="08xxxxxxxxxx"
                    value={profile.phone}
                    onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  />
                )}
              </Field>
            </div>
          </SettingsRow>
          <div className="flex justify-end border-t border-border bg-surface-muted/60 px-5 py-3">
            <Button
              type="submit"
              variant="primary"
              loading={savingProfile}
              disabled={profile.fullName === me.fullName && profile.phone === me.phone}
            >
              Simpan profil
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <form onSubmit={savePassword}>
          <SettingsRow title="Kata sandi" description="Gunakan minimal 8 karakter. Sesi di perangkat ini tetap aktif setelah diganti.">
            <div className="space-y-4">
              {pwError && <p className="text-[13px] text-danger">{pwError}</p>}
              <Field label="Kata sandi saat ini" required>
                {(id) => (
                  <input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    className="input"
                    value={pw.currentPassword}
                    onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))}
                  />
                )}
              </Field>
              <Field label="Kata sandi baru" required>
                {(id) => (
                  <input
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    className="input"
                    value={pw.newPassword}
                    onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
                  />
                )}
              </Field>
              <Field label="Ulangi kata sandi baru" required>
                {(id) => (
                  <input
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    className="input"
                    value={pw.confirm}
                    onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
                  />
                )}
              </Field>
            </div>
          </SettingsRow>
          <div className="flex justify-end border-t border-border bg-surface-muted/60 px-5 py-3">
            <Button type="submit" variant="primary" loading={savingPw} disabled={!pw.currentPassword || !pw.newPassword}>
              Ganti kata sandi
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
