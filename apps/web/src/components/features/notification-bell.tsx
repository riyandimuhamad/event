'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { cn } from '@/components/ui/kit';
import { relativeTime } from '@/lib/audit-labels';

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const POLL_MS = 60_000;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data?.items || []);
      setUnread(json.data?.unread || 0);
      setLoaded(true);
    } catch {
      /* offline: keep the last list */
    }
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markRead = async (id?: string) => {
    setItems((prev) => prev.map((n) => (!id || n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n)));
    setUnread((u) => (id ? Math.max(0, u - 1) : 0));
    await fetch('/api/v1/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id } : {}),
    }).catch(() => undefined);
  };

  const openItem = (n: NotificationRow) => {
    if (!n.readAt) markRead(n.id);
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
        className="relative rounded-md p-1.5 text-text-muted hover:bg-surface-muted hover:text-text"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-surface">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-lg border border-border bg-surface shadow-lg animate-pop-in">
          <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
            <p className="text-[13px] font-semibold text-text">Notifikasi</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => markRead()}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:text-accent-hover"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Tandai semua dibaca
              </button>
            )}
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {!loaded ? (
              <li className="px-3 py-6 text-center text-[13px] text-text-subtle">Memuat…</li>
            ) : items.length === 0 ? (
              <li className="px-3 py-8 text-center text-[13px] text-text-subtle">Belum ada notifikasi.</li>
            ) : (
              items.map((n) => (
                <li key={n.id} className="border-b border-border-subtle last:border-0">
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className={cn('flex w-full gap-2.5 px-3 py-2.5 text-left hover:bg-surface-muted', !n.readAt && 'bg-accent-subtle/40')}
                  >
                    <span className={cn('mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-accent')} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-text">{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[12px] text-text-muted">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-text-subtle">{relativeTime(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
