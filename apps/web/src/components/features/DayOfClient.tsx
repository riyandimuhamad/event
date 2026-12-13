'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, AlertTriangle, XCircle, CloudOff, RefreshCw, Lock, Unlock, ScanLine, Users, Utensils } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Progress, SearchInput, Segmented, StatCard, Tabs, apiRequest, cn } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';
import { formatTime } from '@/lib/format';

interface Slot {
  id: string;
  kind: string;
  label: string;
  startsAt: string;
  endsAt: string;
  targetRecipients: number;
  servedCount: number;
  status: string;
}

interface Recipient {
  id: string;
  code: string;
  fullName: string;
  divisionName: string | null;
  type: string;
  hasCheckedIn: boolean;
  isServed: boolean;
}

interface CheckInRow {
  id: string;
  code: string;
  fullName: string;
  shiftName: string;
  checkedInAt: string;
}

interface QueuedOp {
  clientOpId: string;
  clientTimestamp: string;
  type: 'CHECK_IN' | 'CONSUMPTION_DISTRIBUTION';
  payload: Record<string, unknown>;
  label: string;
}

interface Props {
  orgSlug: string;
  eventId: string;
  canCheckIn: boolean;
  canServe: boolean;
  canReopen: boolean;
  approvedCount: number;
  checkedInToday: number;
  recentCheckIns: CheckInRow[];
  slots: Slot[];
  initialSlotId: string;
  initialRecipients: Recipient[];
}

type CheckInResult = { tone: 'success' | 'warning' | 'danger'; title: string; detail?: string };

function newOpId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function DayOfClient(props: Props) {
  const { orgSlug, eventId, canCheckIn, canServe, canReopen, approvedCount } = props;
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const qs = `orgSlug=${orgSlug}&eventId=${eventId}`;
  const queueKey = `eventops:queue:${eventId}`;

  const [tab, setTab] = useState<'checkin' | 'consumption'>(props.canCheckIn ? 'checkin' : 'consumption');

  // ---- Offline queue (persisted so a reload never loses scans)
  const [queue, setQueue] = useState<QueuedOp[]>([]);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(queueKey);
      if (raw) setQueue(JSON.parse(raw));
    } catch {
      /* ignore corrupt storage */
    }
  }, [queueKey]);
  const persistQueue = useCallback(
    (next: QueuedOp[]) => {
      setQueue(next);
      try {
        localStorage.setItem(queueKey, JSON.stringify(next));
      } catch {
        /* storage full: queue still lives in memory */
      }
    },
    [queueKey]
  );
  const enqueue = (op: Omit<QueuedOp, 'clientOpId' | 'clientTimestamp'>) => {
    const full: QueuedOp = { ...op, clientOpId: newOpId(), clientTimestamp: new Date().toISOString() };
    persistQueue([...queueRef.current, full]);
  };
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const sync = useCallback(async () => {
    const ops = queueRef.current;
    if (ops.length === 0 || syncing) return;
    setSyncing(true);
    try {
      const res = await apiRequest<{ results: Array<{ clientOpId: string; status: string; error?: string }> }>(`/api/v1/sync?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ operations: ops.map(({ label: _label, ...op }) => op) }),
      });
      const rejected = res.results.filter((r) => r.status !== 'SUCCESS');
      const done = new Set(res.results.map((r) => r.clientOpId));
      persistQueue(queueRef.current.filter((op) => !done.has(op.clientOpId)));
      if (rejected.length === 0) {
        toast.success('Sinkronisasi selesai', `${res.results.length} catatan terkirim`);
      } else {
        const first = ops.find((o) => o.clientOpId === rejected[0].clientOpId);
        toast.error(`${rejected.length} catatan ditolak`, `${first?.label || ''}: ${rejected[0].error || 'tidak valid'}`);
      }
      router.refresh();
    } catch (err) {
      toast.error('Sinkronisasi gagal', (err as Error).message);
    } finally {
      setSyncing(false);
    }
  }, [qs, persistQueue, router, syncing, toast]);

  useEffect(() => {
    if (online && queue.length > 0) sync();
    // Only react to connectivity coming back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // ---- Check-in
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const submitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) return;
    setResult(null);

    if (!online) {
      enqueue({ type: 'CHECK_IN', payload: { volunteerCode: value }, label: `Check-in ${value}` });
      setResult({ tone: 'warning', title: `${value} disimpan di perangkat`, detail: 'Akan dikirim otomatis saat koneksi kembali.' });
      setCode('');
      codeRef.current?.focus();
      return;
    }

    setChecking(true);
    try {
      const data = await apiRequest<{
        alreadyCheckedIn: boolean;
        message: string;
        shiftName?: string;
        volunteer: { fullName: string; code: string; divisionName: string | null };
      }>(`/api/v1/volunteers/checkin?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ volunteerCode: value, clientOpId: newOpId() }),
      });
      const who = `${data.volunteer.fullName} · ${data.volunteer.code}`;
      setResult(
        data.alreadyCheckedIn
          ? { tone: 'warning', title: who, detail: data.message }
          : { tone: 'success', title: who, detail: [data.message, data.shiftName && `Shift: ${data.shiftName}`, data.volunteer.divisionName].filter(Boolean).join(' · ') }
      );
      setRecipients((prev) => prev.map((r) => (r.code === data.volunteer.code ? { ...r, hasCheckedIn: true } : r)));
      if (!data.alreadyCheckedIn) router.refresh();
    } catch (err) {
      setResult({ tone: 'danger', title: `Check-in ${value} gagal`, detail: (err as Error).message });
    } finally {
      setChecking(false);
      setCode('');
      codeRef.current?.focus();
    }
  };

  // ---- Consumption
  const [slots, setSlots] = useState(props.slots);
  useEffect(() => setSlots(props.slots), [props.slots]);
  const [slotId, setSlotId] = useState(props.initialSlotId);
  const [recipients, setRecipients] = useState<Recipient[]>(props.initialRecipients);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ready' | 'served' | 'notin' | 'all'>('ready');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [slotBusy, setSlotBusy] = useState(false);
  const slot = slots.find((s) => s.id === slotId);

  const selectSlot = async (id: string) => {
    setSlotId(id);
    setLoadingRecipients(true);
    try {
      setRecipients(await apiRequest<Recipient[]>(`/api/v1/consumption/slots/${id}?${qs}`));
    } catch (err) {
      toast.error('Gagal memuat penerima', (err as Error).message);
    } finally {
      setLoadingRecipients(false);
    }
  };

  const counts = useMemo(
    () => ({
      ready: recipients.filter((r) => r.hasCheckedIn && !r.isServed).length,
      served: recipients.filter((r) => r.isServed).length,
      notin: recipients.filter((r) => !r.hasCheckedIn && !r.isServed).length,
      all: recipients.length,
    }),
    [recipients]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipients.filter((r) => {
      if (filter === 'ready' && !(r.hasCheckedIn && !r.isServed)) return false;
      if (filter === 'served' && !r.isServed) return false;
      if (filter === 'notin' && (r.hasCheckedIn || r.isServed)) return false;
      if (!q) return true;
      return r.fullName.toLowerCase().includes(q) || r.code.toLowerCase().includes(q);
    });
  }, [recipients, filter, query]);

  const serve = async (r: Recipient) => {
    if (!slot) return;
    const markServed = () => {
      setRecipients((prev) => prev.map((x) => (x.id === r.id ? { ...x, isServed: true } : x)));
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? { ...s, servedCount: s.servedCount + 1 } : s)));
    };
    const payload = { slotId: slot.id, recipientType: 'VOLUNTEER', recipientId: r.id, quantity: 1 };

    if (!online) {
      enqueue({ type: 'CONSUMPTION_DISTRIBUTION', payload, label: `${slot.label} · ${r.fullName}` });
      markServed();
      return;
    }
    setBusyId(r.id);
    try {
      await apiRequest(`/api/v1/consumption/distributions?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ ...payload, clientOpId: newOpId() }),
      });
      markServed();
    } catch (err) {
      toast.error(`Gagal memberi jatah ke ${r.fullName}`, (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleSlot = async () => {
    if (!slot) return;
    const next = slot.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    if (next === 'CLOSED') {
      const ok = await toast.confirm({
        title: `Tutup ${slot.label}?`,
        message: canReopen
          ? 'Slot yang ditutup tidak menerima pembagian baru sampai dibuka kembali.'
          : 'Slot yang ditutup tidak menerima pembagian baru. Hanya Event Manager yang bisa membukanya kembali.',
        confirmLabel: 'Tutup slot',
        tone: 'danger',
      });
      if (!ok) return;
    }
    setSlotBusy(true);
    try {
      await apiRequest(`/api/v1/consumption/slots/${slot.id}?${qs}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? { ...s, status: next } : s)));
      toast.success(next === 'CLOSED' ? 'Slot ditutup' : 'Slot dibuka kembali', slot.label);
    } catch (err) {
      toast.error('Gagal mengubah slot', (err as Error).message);
    } finally {
      setSlotBusy(false);
    }
  };

  const totalServed = slots.reduce((a, s) => a + s.servedCount, 0);
  const totalTarget = slots.reduce((a, s) => a + s.targetRecipients, 0);
  const openSlots = slots.filter((s) => s.status === 'OPEN').length;
  const attendancePct = approvedCount ? Math.round((props.checkedInToday / approvedCount) * 100) : 0;

  const tabs = [
    ...(canCheckIn ? [{ value: 'checkin' as const, label: 'Check-in', icon: <ScanLine className="h-4 w-4" /> }] : []),
    ...(slots.length > 0 || canServe ? [{ value: 'consumption' as const, label: 'Konsumsi', icon: <Utensils className="h-4 w-4" /> }] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hari H"
        description="Check-in volunteer dan pembagian konsumsi per slot. Tetap bisa dipakai saat sinyal putus."
        actions={
          queue.length > 0 ? (
            <Button variant="secondary" icon={<RefreshCw className={cn('h-4 w-4', syncing && 'animate-spin')} />} disabled={!online || syncing} onClick={sync}>
              Kirim {queue.length} catatan
            </Button>
          ) : undefined
        }
      />

      {!online && (
        <div className="flex items-start gap-3 rounded-lg border border-warning/25 bg-warning-subtle px-4 py-3 text-sm text-warning">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium">Sedang offline</div>
            <div className="opacity-90">Check-in dan pembagian konsumsi disimpan di perangkat ini, lalu dikirim otomatis saat koneksi kembali.</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Check-in hari ini" value={props.checkedInToday} hint={`dari ${approvedCount} volunteer (${attendancePct}%)`} tone="success" icon={<Users className="h-4 w-4" />} />
        <StatCard label="Porsi terbagi" value={totalServed} hint={`target ${totalTarget}`} />
        <StatCard label="Slot dibuka" value={openSlots} hint={`dari ${slots.length} slot`} />
        <StatCard label="Menunggu dikirim" value={queue.length} hint={queue.length ? 'Tersimpan di perangkat' : 'Semua sudah tersinkron'} tone={queue.length ? 'warning' : 'neutral'} />
      </div>

      {tabs.length > 1 && <Tabs value={tab} onChange={setTab} items={tabs} />}

      {tab === 'checkin' && canCheckIn ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Pos check-in" description="Ketik kode di ID card, atau gunakan pemindai barcode yang bekerja seperti keyboard." />
            <div className="px-5 pb-5">
              <form onSubmit={submitCheckIn} className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={codeRef}
                  className="input h-12 flex-1 font-mono text-lg uppercase tracking-wide"
                  placeholder="VOL-0001"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoFocus
                  autoComplete="off"
                  aria-label="Kode volunteer"
                />
                <Button type="submit" variant="primary" size="lg" loading={checking} className="h-12">
                  Check-in
                </Button>
              </form>

              {result && (
                <div
                  role="status"
                  className={cn(
                    'mt-4 flex items-start gap-3 rounded-lg border p-4',
                    result.tone === 'success' && 'border-success/25 bg-success-subtle text-success',
                    result.tone === 'warning' && 'border-warning/25 bg-warning-subtle text-warning',
                    result.tone === 'danger' && 'border-danger/25 bg-danger-subtle text-danger'
                  )}
                >
                  {result.tone === 'success' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : result.tone === 'warning' ? <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0" />}
                  <div className="min-w-0">
                    <div className="font-semibold">{result.title}</div>
                    {result.detail && <div className="text-sm opacity-90">{result.detail}</div>}
                  </div>
                </div>
              )}

              <div className="mt-5">
                <div className="mb-1.5 flex justify-between text-xs text-text-muted">
                  <span>Kehadiran hari ini</span>
                  <span className="tabular-nums">{props.checkedInToday}/{approvedCount}</span>
                </div>
                <Progress value={attendancePct} tone="success" />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Check-in terakhir" />
            <div className="px-5 pb-4">
              {props.recentCheckIns.length === 0 ? (
                <p className="text-sm text-text-muted">Belum ada check-in hari ini.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {props.recentCheckIns.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-text">{c.fullName}</div>
                        <div className="truncate text-xs text-text-muted">{c.code} · {c.shiftName}</div>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-text-muted">{formatTime(c.checkedInAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      ) : slots.length === 0 ? (
        <Card>
          <EmptyState icon={<Utensils className="h-5 w-5" />} title="Belum ada slot konsumsi" description="Slot konsumsi (sarapan, makan siang, dst.) dibuat oleh Event Manager untuk tiap hari acara." />
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {slots.map((s) => {
              const pct = s.targetRecipients ? Math.min(100, Math.round((s.servedCount / s.targetRecipients) * 100)) : 0;
              const active = s.id === slotId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectSlot(s.id)}
                  className={cn(
                    'w-[220px] shrink-0 rounded-xl border bg-surface p-3.5 text-left transition-colors',
                    active ? 'border-accent ring-2 ring-accent/15' : 'border-border hover:border-text-muted/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-text">{s.label}</span>
                    {s.status === 'CLOSED' && <Lock className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-label="Ditutup" />}
                  </div>
                  <div className="mt-0.5 text-xs text-text-muted">
                    {new Date(s.startsAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })} · {formatTime(s.startsAt)}–{formatTime(s.endsAt)}
                  </div>
                  <Progress value={pct} className="mt-3" tone={s.status === 'CLOSED' ? 'neutral' : 'accent'} />
                  <div className="mt-1.5 text-xs tabular-nums text-text-muted">{s.servedCount} / {s.targetRecipients} porsi</div>
                </button>
              );
            })}
          </div>

          {slot && (
            <Card className="overflow-hidden p-0">
              <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-semibold text-text">{slot.label}</h2>
                    <Badge tone={slot.status === 'OPEN' ? 'success' : 'neutral'}>{slot.status === 'OPEN' ? 'Dibuka' : 'Ditutup'}</Badge>
                  </div>
                  <p className="mt-0.5 text-[13px] text-text-muted">Jatah hanya bisa diberikan ke volunteer yang sudah check-in hari ini, satu kali per slot.</p>
                </div>
                {canServe && (slot.status === 'OPEN' || canReopen) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={slotBusy}
                    icon={slot.status === 'OPEN' ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    onClick={toggleSlot}
                  >
                    {slot.status === 'OPEN' ? 'Tutup slot' : 'Buka kembali'}
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-3 border-b border-border px-5 py-3 md:flex-row md:items-center md:justify-between">
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { value: 'ready', label: `Siap diberi (${counts.ready})` },
                    { value: 'served', label: `Sudah (${counts.served})` },
                    { value: 'notin', label: `Belum check-in (${counts.notin})` },
                    { value: 'all', label: `Semua (${counts.all})` },
                  ]}
                />
                <SearchInput value={query} onChange={setQuery} placeholder="Cari nama atau kode" className="md:w-64" />
              </div>

              {loadingRecipients ? (
                <div className="px-5 py-10 text-center text-sm text-text-muted">Memuat penerima…</div>
              ) : visible.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-text-muted">Tidak ada penerima di daftar ini.</div>
              ) : (
                <ul className="max-h-[520px] divide-y divide-border overflow-y-auto">
                  {visible.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-text">{r.fullName}</div>
                        <div className="truncate text-xs text-text-muted">
                          <span className="font-mono">{r.code}</span>
                          {r.divisionName && ` · ${r.divisionName}`}
                        </div>
                      </div>
                      {r.isServed ? (
                        <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Sudah</Badge>
                      ) : !r.hasCheckedIn ? (
                        <Badge>Belum check-in</Badge>
                      ) : canServe && slot.status === 'OPEN' ? (
                        <Button size="sm" variant="primary" loading={busyId === r.id} onClick={() => serve(r)}>
                          Beri jatah
                        </Button>
                      ) : (
                        <Badge tone="info">Siap</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
