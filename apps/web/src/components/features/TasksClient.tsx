'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, CheckCircle2, Circle, CircleDot, Download, ListTodo, Plus, Trash2 } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Segmented,
  apiRequest,
  buttonClass,
  cn,
  formatDate,
  fromWibInput,
  toWibInput,
} from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

type Status = 'TODO' | 'IN_PROGRESS' | 'DONE';
type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  status: Status;
  priority: Priority;
  dueAt: string | null;
  completedAt: string | null;
  divisionId: string;
  assigneeId: string | null;
  division: { id: string; name: string; code: string };
  assignee: { id: string; fullName: string } | null;
}

interface Props {
  orgSlug: string;
  eventId: string;
  currentUserId: string;
  ownDivisionId: string | null;
  initialTasks: TaskRow[];
  divisions: Array<{ id: string; name: string; code: string }>;
  members: Array<{ id: string; fullName: string }>;
  writableDivisions: string[];
  canExport: boolean;
}

const COLUMNS: Array<{ status: Status; label: string; icon: React.ReactNode }> = [
  { status: 'TODO', label: 'Belum mulai', icon: <Circle className="h-3.5 w-3.5 text-text-subtle" /> },
  { status: 'IN_PROGRESS', label: 'Dikerjakan', icon: <CircleDot className="h-3.5 w-3.5 text-info" /> },
  { status: 'DONE', label: 'Selesai', icon: <CheckCircle2 className="h-3.5 w-3.5 text-success" /> },
];

const PRIORITY: Record<Priority, { label: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  LOW: { label: 'Rendah', tone: 'neutral' },
  MEDIUM: { label: 'Sedang', tone: 'neutral' },
  HIGH: { label: 'Tinggi', tone: 'danger' },
};

const NEXT: Record<Status, { status: Status; label: string } | null> = {
  TODO: { status: 'IN_PROGRESS', label: 'Mulai' },
  IN_PROGRESS: { status: 'DONE', label: 'Selesai' },
  DONE: null,
};

const emptyForm = { title: '', description: '', divisionId: '', assigneeId: '', dueAt: '', priority: 'MEDIUM' as Priority, status: 'TODO' as Status };

export function TasksClient(props: Props) {
  const { orgSlug, eventId, divisions, members, writableDivisions } = props;
  const router = useRouter();
  const toast = useToast();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const [tasks, setTasks] = useState(props.initialTasks);
  const [scope, setScope] = useState<'all' | 'mine' | 'division'>(props.ownDivisionId ? 'division' : 'all');
  const [division, setDivision] = useState('');
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canWriteAny = writableDivisions.length > 0;
  const canWrite = (t: TaskRow) => writableDivisions.includes(t.divisionId);
  const now = Date.now();

  const visible = useMemo(
    () =>
      tasks.filter((t) => {
        if (scope === 'mine' && t.assigneeId !== props.currentUserId) return false;
        if (scope === 'division' && props.ownDivisionId && t.divisionId !== props.ownDivisionId) return false;
        if (division && t.divisionId !== division) return false;
        return true;
      }),
    [tasks, scope, division, props.currentUserId, props.ownDivisionId]
  );

  const done = tasks.filter((t) => t.status === 'DONE').length;
  const overdue = tasks.filter((t) => t.status !== 'DONE' && t.dueAt && new Date(t.dueAt).getTime() < now).length;

  const openCreate = () => {
    setForm({ ...emptyForm, divisionId: writableDivisions.includes(props.ownDivisionId || '') ? props.ownDivisionId! : writableDivisions[0] || '' });
    setEditing(null);
    setCreating(true);
  };
  const openEdit = (t: TaskRow) => {
    setForm({
      title: t.title,
      description: t.description || '',
      divisionId: t.divisionId,
      assigneeId: t.assigneeId || '',
      dueAt: toWibInput(t.dueAt),
      priority: t.priority,
      status: t.status,
    });
    setEditing(t);
    setCreating(true);
  };

  const replace = (row: TaskRow) => setTasks((prev) => (prev.some((t) => t.id === row.id) ? prev.map((t) => (t.id === row.id ? row : t)) : [...prev, row]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: form.title,
      description: form.description || null,
      divisionId: form.divisionId,
      assigneeId: form.assigneeId || null,
      dueAt: fromWibInput(form.dueAt),
      priority: form.priority,
      ...(editing ? { status: form.status } : {}),
    };
    try {
      const row = editing
        ? await apiRequest<TaskRow>(`/api/v1/tasks/${editing.id}?${qs}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : await apiRequest<TaskRow>(`/api/v1/tasks?${qs}`, { method: 'POST', body: JSON.stringify(payload) });
      replace(row);
      setCreating(false);
      toast.success(editing ? 'Tugas diperbarui' : 'Tugas dibuat');
      router.refresh();
    } catch (err) {
      toast.error('Gagal menyimpan tugas', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const move = async (t: TaskRow, status: Status) => {
    setBusyId(t.id);
    try {
      replace(await apiRequest<TaskRow>(`/api/v1/tasks/${t.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ status }) }));
    } catch (err) {
      toast.error('Gagal mengubah status', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await toast.confirm({ title: `Hapus tugas "${editing.title}"?`, confirmLabel: 'Hapus', tone: 'danger' });
    if (!ok) return;
    try {
      await apiRequest(`/api/v1/tasks/${editing.id}?${qs}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== editing.id));
      setCreating(false);
      toast.success('Tugas dihapus');
    } catch (err) {
      toast.error('Gagal menghapus tugas', (err as Error).message);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tugas"
        description="Pekerjaan tiap divisi sampai hari H: siapa mengerjakan apa, dan kapan tenggatnya."
        meta={
          tasks.length > 0 ? (
            <>
              <span>
                <span className="font-medium text-text tabular-nums">{done}</span>/{tasks.length} selesai
              </span>
              {overdue > 0 && <span className="text-danger">{overdue} lewat tenggat</span>}
            </>
          ) : undefined
        }
        actions={
          <>
            {props.canExport && tasks.length > 0 && (
              <a href={`/api/v1/events/${eventId}/export?type=tasks&orgSlug=${orgSlug}`} className={buttonClass('secondary', 'md')}>
                <Download className="h-4 w-4" /> Ekspor CSV
              </a>
            )}
            {canWriteAny && tasks.length > 0 && (
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Tugas baru
              </Button>
            )}
          </>
        }
      />

      {tasks.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<ListTodo className="h-5 w-5" />}
            title="Belum ada tugas"
            description={
              canWriteAny
                ? 'Pecah persiapan event jadi tugas kecil per divisi, lalu tunjuk penanggung jawabnya.'
                : 'Tugas yang dibuat ketua divisi atau manajer event akan muncul di sini.'
            }
            action={
              canWriteAny ? (
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Buat tugas pertama
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={scope}
              onChange={setScope}
              items={[
                ...(props.ownDivisionId ? [{ value: 'division' as const, label: 'Divisi saya' }] : []),
                { value: 'all' as const, label: 'Semua' },
                { value: 'mine' as const, label: 'Ditugaskan ke saya' },
              ]}
            />
            {scope === 'all' && (
              <select className="input h-8 w-auto py-0 text-[13px]" value={division} onChange={(e) => setDivision(e.target.value)} aria-label="Filter divisi">
                <option value="">Semua divisi</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {COLUMNS.map((col) => {
              const items = visible.filter((t) => t.status === col.status);
              return (
                <section key={col.status} className="rounded-lg border border-border bg-surface-muted/60 p-2" aria-label={col.label}>
                  <header className="flex items-center gap-2 px-2 pb-2 pt-1">
                    {col.icon}
                    <h2 className="text-[13px] font-semibold text-text">{col.label}</h2>
                    <span className="text-[12px] tabular-nums text-text-subtle">{items.length}</span>
                  </header>
                  <ul className="space-y-2">
                    {items.length === 0 && <li className="rounded-md px-2 py-6 text-center text-[12.5px] text-text-subtle">Kosong</li>}
                    {items.map((t) => {
                      const late = t.status !== 'DONE' && t.dueAt && new Date(t.dueAt).getTime() < now;
                      const next = NEXT[t.status];
                      return (
                        <li key={t.id} className="rounded-md border border-border bg-surface p-3 shadow-xs">
                          <button type="button" onClick={() => openEdit(t)} className="block w-full text-left" disabled={!canWrite(t)}>
                            <p className={cn('text-[13px] font-medium text-text', t.status === 'DONE' && 'text-text-muted line-through decoration-text-subtle')}>
                              {t.title}
                            </p>
                            {t.description && <p className="mt-0.5 line-clamp-2 text-[12px] text-text-muted">{t.description}</p>}
                          </button>
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <Badge>{t.division.code}</Badge>
                            {t.priority === 'HIGH' && <Badge tone="danger">Prioritas tinggi</Badge>}
                            {t.dueAt && (
                              <span className={cn('inline-flex items-center gap-1 text-[11.5px]', late ? 'font-medium text-danger' : 'text-text-muted')}>
                                <CalendarClock className="h-3 w-3" />
                                {formatDate(t.dueAt, true)}
                              </span>
                            )}
                          </div>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            {t.assignee ? (
                              <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-text-muted">
                                <Avatar name={t.assignee.fullName} size={20} />
                                <span className="truncate">{t.assignee.id === props.currentUserId ? 'Anda' : t.assignee.fullName}</span>
                              </span>
                            ) : (
                              <span className="text-[12px] text-text-subtle">Belum ditunjuk</span>
                            )}
                            {next && canWrite(t) && (
                              <Button size="sm" loading={busyId === t.id} onClick={() => move(t, next.status)}>
                                {next.label}
                              </Button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={editing ? 'Ubah tugas' : 'Tugas baru'}
        footer={
          <>
            {editing && (
              <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>
                Hapus
              </Button>
            )}
            <Button onClick={() => setCreating(false)}>Batal</Button>
            <Button variant="primary" type="submit" form="task-form" loading={saving}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="task-form" onSubmit={save} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Judul tugas" required className="sm:col-span-2">
            {(id) => <input id={id} className="input" value={form.title} onChange={set('title')} placeholder="Contoh: Konfirmasi rider teknis band pembuka" required />}
          </Field>
          <Field label="Detail" className="sm:col-span-2">
            {(id) => <textarea id={id} className="input min-h-[72px]" value={form.description} onChange={set('description')} />}
          </Field>
          <Field label="Divisi" required>
            {(id) => (
              <select id={id} className="input" value={form.divisionId} onChange={set('divisionId')} required>
                <option value="">Pilih divisi</option>
                {divisions
                  .filter((d) => writableDivisions.includes(d.id))
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
          <Field label="Penanggung jawab">
            {(id) => (
              <select id={id} className="input" value={form.assigneeId} onChange={set('assigneeId')}>
                <option value="">Belum ditunjuk</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Tenggat (WIB)">
            {(id) => <input id={id} type="datetime-local" className="input" value={form.dueAt} onChange={set('dueAt')} />}
          </Field>
          <Field label="Prioritas">
            {(id) => (
              <select id={id} className="input" value={form.priority} onChange={set('priority')}>
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY[p].label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {editing && (
            <Field label="Status" className="sm:col-span-2">
              {(id) => (
                <select id={id} className="input" value={form.status} onChange={set('status')}>
                  {COLUMNS.map((c) => (
                    <option key={c.status} value={c.status}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
        </form>
      </Modal>
    </div>
  );
}
