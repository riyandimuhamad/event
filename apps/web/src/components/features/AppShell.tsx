'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Network,
  ShieldCheck,
  HeartHandshake,
  ClipboardList,
  Truck,
  Mic2,
  BadgeDollarSign,
  PackageOpen,
  CalendarCheck,
  Award,
  CalendarRange,
  ChevronsUpDown,
  Check,
  LogOut,
  Menu,
  X,
  WifiOff,
  Plus,
} from 'lucide-react';
import { Actor, RbacGuard } from '@eventops/shared';
import { t } from '@/lib/i18n';
import { Avatar, cn } from '@/components/ui/kit';

export interface ShellEvent {
  id: string;
  name: string;
}

interface AppShellProps {
  orgSlug: string;
  orgName: string;
  event: ShellEvent | null;
  events: ShellEvent[];
  actor: Actor;
  user: { name: string; email: string; roleLabel: string };
  children: React.ReactNode;
}

type NavItem = { title: string; href: string; icon: React.ElementType; show: boolean };

function useNavGroups(orgSlug: string, eventId: string | null, actor: Actor) {
  if (!eventId) return [];
  const base = `/${orgSlug}/events/${eventId}`;
  const ctx = { organizationId: actor.organizationId, eventId };
  const can = (r: Parameters<typeof RbacGuard.can>[2]) => RbacGuard.can(actor, 'read', r, ctx);

  const groups: Array<{ label?: string; items: NavItem[] }> = [
    {
      items: [{ title: t('nav.overview'), href: `${base}/overview`, icon: LayoutDashboard, show: true }],
    },
    {
      label: 'Tim',
      items: [
        { title: t('nav.divisions'), href: `${base}/divisions`, icon: Network, show: can('division') },
        { title: t('nav.committee'), href: `${base}/committee`, icon: ShieldCheck, show: can('committee') },
        { title: t('nav.volunteers'), href: `${base}/volunteers`, icon: HeartHandshake, show: can('volunteer') },
      ],
    },
    {
      label: 'Operasional',
      items: [
        { title: t('nav.requisitions'), href: `${base}/requisitions`, icon: ClipboardList, show: can('requisition') },
        { title: t('nav.vendors'), href: `${base}/vendors`, icon: Truck, show: can('vendor') },
        { title: t('nav.talents'), href: `${base}/talents`, icon: Mic2, show: can('talent') },
        { title: t('nav.sponsors'), href: `${base}/sponsors`, icon: BadgeDollarSign, show: can('sponsor') },
      ],
    },
    {
      label: 'Fase event',
      items: [
        { title: t('nav.preEvent'), href: `${base}/pre-event`, icon: PackageOpen, show: can('logistics') },
        { title: t('nav.dayOf'), href: `${base}/day-of`, icon: CalendarCheck, show: can('consumption') || can('checkin') },
        { title: t('nav.postEvent'), href: `${base}/post-event`, icon: Award, show: can('benefit') },
      ],
    },
  ];

  return groups.map((g) => ({ ...g, items: g.items.filter((i) => i.show) })).filter((g) => g.items.length > 0);
}

function EventSwitcher({
  orgSlug,
  orgName,
  event,
  events,
  canCreate,
}: {
  orgSlug: string;
  orgName: string;
  event: ShellEvent | null;
  events: ShellEvent[];
  canCreate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Keep the current module when switching events.
  const section = event ? pathname.split(`/${event.id}/`)[1]?.split('/')[0] || 'overview' : 'overview';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-left hover:bg-surface-muted"
      >
        <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-accent text-white text-xs font-bold">
          EO
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[11px] text-text-muted">{orgName}</span>
          <span className="block truncate text-[13px] font-medium text-text">{event ? event.name : 'Pilih event'}</span>
        </span>
        <ChevronsUpDown className="w-4 h-4 text-text-subtle flex-shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-lg border border-border bg-surface p-1 shadow-lg animate-fade-in">
          <p className="px-2 pt-1.5 pb-1 text-[11px] font-medium text-text-muted">Event</p>
          <div className="max-h-64 overflow-y-auto">
            {events.length === 0 && <p className="px-2 py-1.5 text-[13px] text-text-muted">Belum ada event</p>}
            {events.map((ev) => (
              <Link
                key={ev.id}
                href={`/${orgSlug}/events/${ev.id}/${section}`}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] text-text hover:bg-surface-muted"
              >
                <span className="truncate">{ev.name}</span>
                {event?.id === ev.id && <Check className="w-3.5 h-3.5 text-accent flex-shrink-0" />}
              </Link>
            ))}
          </div>
          <div className="mt-1 border-t border-border pt-1">
            <Link
              href={`/${orgSlug}/events`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-text hover:bg-surface-muted"
            >
              <CalendarRange className="w-3.5 h-3.5 text-text-muted" />
              Semua event
            </Link>
            {canCreate && (
              <Link
                href={`/${orgSlug}/events?new=1`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-text hover:bg-surface-muted"
              >
                <Plus className="w-3.5 h-3.5 text-text-muted" />
                Buat event baru
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: AppShellProps['user'] }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const logout = async () => {
    setLoggingOut(true);
    await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  };

  return (
    <div className="relative" ref={ref}>
      {open && (
        <div className="absolute bottom-full left-0 right-0 z-50 mb-1 rounded-lg border border-border bg-surface p-1 shadow-lg animate-fade-in">
          <div className="px-2 py-1.5">
            <p className="truncate text-[13px] font-medium">{user.name}</p>
            <p className="truncate text-xs text-text-muted">{user.email}</p>
          </div>
          <div className="border-t border-border mt-1 pt-1">
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-danger hover:bg-danger-subtle disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              {loggingOut ? 'Keluar…' : 'Keluar'}
            </button>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-surface-muted"
      >
        <Avatar name={user.name} size={30} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{user.name}</span>
          <span className="block truncate text-[11px] text-text-muted">{user.roleLabel}</span>
        </span>
        <ChevronsUpDown className="w-4 h-4 text-text-subtle flex-shrink-0" />
      </button>
    </div>
  );
}

function OfflineBanner() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  if (online) return null;
  return (
    <div className="flex items-center gap-2 bg-warning-subtle px-4 py-2 text-[13px] text-warning border-b border-warning/20">
      <WifiOff className="w-4 h-4" />
      Anda sedang offline. Aksi di halaman Hari H disimpan di perangkat dan dikirim saat online.
    </div>
  );
}

export function AppShell({ orgSlug, orgName, event, events, actor, user, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = useNavGroups(orgSlug, event?.id ?? null, actor);
  const canManageEvents = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN';

  useEffect(() => setMobileOpen(false), [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <EventSwitcher orgSlug={orgSlug} orgName={orgName} event={event} events={events} canCreate={canManageEvents} />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Navigasi utama">
        {canManageEvents && (
          <Link
            href={`/${orgSlug}/events`}
            className={cn(
              'mb-1 flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
              pathname === `/${orgSlug}/events`
                ? 'bg-accent-subtle text-accent font-medium'
                : 'text-text-muted hover:bg-surface-muted hover:text-text'
            )}
          >
            <CalendarRange className="w-4 h-4" />
            Semua event
          </Link>
        )}
        {groups.map((group, gi) => (
          <div key={gi} className={gi > 0 || canManageEvents ? 'mt-4' : ''}>
            {group.label && (
              <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-text-subtle">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
                        active
                          ? 'bg-accent-subtle text-accent font-medium'
                          : 'text-text-muted hover:bg-surface-muted hover:text-text'
                      )}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-2">
        <UserMenu user={user} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-surface lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-xl animate-fade-in">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-2 top-3.5 z-10 p-2 rounded-md text-text-muted hover:bg-surface-muted"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="h-full pt-10">{sidebar}</div>
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface px-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
            className="p-2 rounded-md text-text hover:bg-surface-muted"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] text-text-muted">{orgName}</p>
            <p className="truncate text-sm font-medium">{event?.name || 'Semua event'}</p>
          </div>
          <Avatar name={user.name} size={30} />
        </header>

        <OfflineBanner />

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
