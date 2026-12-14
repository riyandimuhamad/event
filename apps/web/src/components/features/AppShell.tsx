'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutGrid,
  Network,
  ShieldCheck,
  Users,
  ClipboardList,
  Truck,
  Mic2,
  Handshake,
  PackageOpen,
  ScanLine,
  Award,
  CalendarDays,
  ChevronsUpDown,
  ChevronDown,
  ChevronRight,
  Check,
  LogOut,
  Menu,
  X,
  WifiOff,
  Plus,
  Settings,
  UserRound,
  ListTodo,
  Wallet,
  CalendarRange,
  ShieldAlert,
  FileBarChart,
} from 'lucide-react';
import { Actor, RbacGuard } from '@eventops/shared';
import { Avatar, cn } from '@/components/ui/kit';
import { LogoMark } from '@/components/ui/logo';
import { NotificationBell } from './notification-bell';
import { CommandSearch, SearchItem } from './command-search';

export interface ShellEvent {
  id: string;
  name: string;
}

interface AppShellProps {
  orgSlug: string;
  orgName: string;
  event: ShellEvent | null;
  events: ShellEvent[];
  organizations?: Array<{ slug: string; name: string }>;
  actor: Actor;
  user: { name: string; email: string; roleLabel: string };
  children: React.ReactNode;
}

type NavItem = { title: string; href: string; icon: React.ElementType; show: boolean };

const SECTION_TITLES: Record<string, string> = {
  overview: 'Ringkasan',
  divisions: 'Divisi',
  committee: 'Panitia',
  volunteers: 'Volunteer',
  requisitions: 'Kebutuhan',
  vendors: 'Vendor & kru',
  talents: 'Talent',
  sponsors: 'Sponsor',
  'pre-event': 'Pra-event',
  'day-of': 'Hari H',
  'post-event': 'Pasca-event',
  tasks: 'Tugas',
  rundown: 'Rundown',
  budget: 'Anggaran',
  incidents: 'Insiden',
  report: 'Laporan',
};

function eventNav(orgSlug: string, eventId: string, actor: Actor) {
  const base = `/${orgSlug}/events/${eventId}`;
  const ctx = { organizationId: actor.organizationId, eventId };
  const can = (r: Parameters<typeof RbacGuard.can>[2]) => RbacGuard.can(actor, 'read', r, ctx);
  const external = ['SPONSOR_REP', 'TALENT_MANAGER', 'VENDOR_ADMIN', 'VENDOR_CREW'].includes(actor.eventRole || '');

  const groups: Array<{ label?: string; items: NavItem[] }> = [
    { items: [{ title: 'Ringkasan', href: `${base}/overview`, icon: LayoutGrid, show: !external }] },
    {
      label: 'Tim',
      items: [
        { title: 'Divisi', href: `${base}/divisions`, icon: Network, show: can('division') },
        { title: 'Panitia', href: `${base}/committee`, icon: ShieldCheck, show: can('committee') },
        { title: 'Volunteer', href: `${base}/volunteers`, icon: Users, show: can('volunteer') },
        { title: 'Tugas', href: `${base}/tasks`, icon: ListTodo, show: can('task') },
      ],
    },
    {
      label: 'Operasional',
      items: [
        { title: 'Kebutuhan', href: `${base}/requisitions`, icon: ClipboardList, show: can('requisition') },
        { title: 'Anggaran', href: `${base}/budget`, icon: Wallet, show: can('budget') },
        { title: 'Vendor & kru', href: `${base}/vendors`, icon: Truck, show: can('vendor') },
        { title: 'Talent', href: `${base}/talents`, icon: Mic2, show: can('talent') },
        { title: 'Sponsor', href: `${base}/sponsors`, icon: Handshake, show: can('sponsor') },
      ],
    },
    {
      label: 'Pelaksanaan',
      items: [
        { title: 'Pra-event', href: `${base}/pre-event`, icon: PackageOpen, show: can('logistics') },
        { title: 'Rundown', href: `${base}/rundown`, icon: CalendarRange, show: can('rundown') },
        { title: 'Hari H', href: `${base}/day-of`, icon: ScanLine, show: can('consumption') || can('checkin') },
        { title: 'Insiden', href: `${base}/incidents`, icon: ShieldAlert, show: can('incident') },
        { title: 'Pasca-event', href: `${base}/post-event`, icon: Award, show: can('benefit') },
        { title: 'Laporan', href: `${base}/report`, icon: FileBarChart, show: can('report') },
      ],
    },
  ];

  return groups.map((g) => ({ ...g, items: g.items.filter((i) => i.show) })).filter((g) => g.items.length > 0);
}

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

function Menu_({ open, children, className }: { open: boolean; children: React.ReactNode; className?: string }) {
  if (!open) return null;
  return (
    <div className={cn('absolute z-50 rounded-lg border border-border bg-surface p-1 shadow-lg animate-pop-in', className)}>
      {children}
    </div>
  );
}

const menuItem = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-text hover:bg-surface-muted';

function OrgSwitcher({
  orgSlug,
  orgName,
  organizations,
}: {
  orgSlug: string;
  orgName: string;
  organizations: Array<{ slug: string; name: string }>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-surface-muted"
      >
        <LogoMark size={26} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-text">{orgName}</span>
          <span className="block text-[11px] text-text-subtle">EventOps</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 flex-shrink-0 text-text-subtle" />
      </button>
      <Menu_ open={open} className="left-0 right-0 mt-1">
        <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium text-text-subtle">Organisasi</p>
        {organizations.map((o) => (
          <Link key={o.slug} href={`/${o.slug}/events`} onClick={() => setOpen(false)} className={menuItem}>
            <span className="min-w-0 flex-1 truncate">{o.name}</span>
            {o.slug === orgSlug && <Check className="h-3.5 w-3.5 text-accent" />}
          </Link>
        ))}
        <div className="my-1 border-t border-border" />
        <Link href="/onboarding/new" onClick={() => setOpen(false)} className={cn(menuItem, 'text-text-muted')}>
          <Plus className="h-3.5 w-3.5" /> Buat organisasi baru
        </Link>
      </Menu_>
    </div>
  );
}

function EventSwitcher({
  orgSlug,
  event,
  events,
  canCreate,
}: {
  orgSlug: string;
  event: ShellEvent | null;
  events: ShellEvent[];
  canCreate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  const pathname = usePathname();
  const section = event ? pathname.split(`/${event.id}/`)[1]?.split('/')[0] || 'overview' : 'overview';

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-w-0 max-w-[260px] items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] font-medium text-text hover:bg-surface-muted"
      >
        <span className="truncate">{event ? event.name : 'Pilih event'}</span>
        <ChevronDown className="h-3.5 w-3.5 flex-shrink-0 text-text-subtle" />
      </button>
      <Menu_ open={open} className="left-0 mt-1 w-72">
        <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium text-text-subtle">Event</p>
        <div className="max-h-72 overflow-y-auto">
          {events.length === 0 && <p className="px-2 py-1.5 text-[13px] text-text-muted">Belum ada event</p>}
          {events.map((ev) => (
            <Link key={ev.id} href={`/${orgSlug}/events/${ev.id}/${section}`} onClick={() => setOpen(false)} className={menuItem}>
              <span className="min-w-0 flex-1 truncate">{ev.name}</span>
              {event?.id === ev.id && <Check className="h-3.5 w-3.5 text-accent" />}
            </Link>
          ))}
        </div>
        <div className="my-1 border-t border-border" />
        <Link href={`/${orgSlug}/events`} onClick={() => setOpen(false)} className={cn(menuItem, 'text-text-muted')}>
          <CalendarDays className="h-3.5 w-3.5" /> Semua event
        </Link>
        {canCreate && (
          <Link href={`/${orgSlug}/events?new=1`} onClick={() => setOpen(false)} className={cn(menuItem, 'text-text-muted')}>
            <Plus className="h-3.5 w-3.5" /> Buat event
          </Link>
        )}
      </Menu_>
    </div>
  );
}

function UserMenu({ user, orgSlug }: { user: AppShellProps['user']; orgSlug: string }) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const ref = useClickOutside(open, () => setOpen(false));
  const router = useRouter();

  const logout = async () => {
    setLoggingOut(true);
    await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Menu akun"
        className="flex items-center gap-2 rounded-full p-0.5 hover:bg-surface-muted"
      >
        <Avatar name={user.name} size={28} />
      </button>
      <Menu_ open={open} className="right-0 mt-1.5 w-64">
        <div className="px-2 py-2">
          <p className="truncate text-[13px] font-medium text-text">{user.name}</p>
          <p className="truncate text-[12px] text-text-muted">{user.email}</p>
          <p className="mt-1.5 inline-flex rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-text-muted">
            {user.roleLabel}
          </p>
        </div>
        <div className="my-1 border-t border-border" />
        <Link href={`/${orgSlug}/settings?tab=account`} onClick={() => setOpen(false)} className={menuItem}>
          <UserRound className="h-3.5 w-3.5 text-text-muted" /> Akun saya
        </Link>
        <button type="button" onClick={logout} disabled={loggingOut} className={cn(menuItem, 'text-danger hover:bg-danger-subtle')}>
          <LogOut className="h-3.5 w-3.5" /> {loggingOut ? 'Keluar…' : 'Keluar'}
        </button>
      </Menu_>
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
    <div className="flex items-center gap-2 border-b border-warning/20 bg-warning-subtle px-4 py-2 text-[13px] text-warning">
      <WifiOff className="h-4 w-4" />
      Offline. Check-in dan konsumsi di halaman Hari H disimpan di perangkat dan dikirim saat online.
    </div>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex h-[34px] items-center gap-3 rounded-[10px] px-2.5 text-[13.5px] transition-colors',
        active
          ? 'bg-ink font-medium text-white shadow-[0_6px_16px_-6px_rgb(30_32_56/0.55)]'
          : 'text-text-muted hover:bg-surface-sunken hover:text-text'
      )}
    >
      <Icon className={cn('h-[17px] w-[17px] flex-shrink-0', active ? 'text-white' : 'text-text-subtle group-hover:text-text-muted')} />
      <span className="truncate">{item.title}</span>
    </Link>
  );
}

export function AppShell({ orgSlug, orgName, event, events, organizations, actor, user, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = event ? eventNav(orgSlug, event.id, actor) : [];
  const isOrgManager = actor.orgRole === 'OWNER' || actor.orgRole === 'ADMIN';
  const orgs = organizations && organizations.length > 0 ? organizations : [{ slug: orgSlug, name: orgName }];

  useEffect(() => setMobileOpen(false), [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const section = event ? pathname.split(`/${event.id}/`)[1]?.split('/')[0] : undefined;
  const pageTitle = section
    ? SECTION_TITLES[section]
    : pathname.endsWith('/settings')
      ? 'Pengaturan'
      : 'Semua event';

  const orgLinks: NavItem[] = [
    { title: 'Semua event', href: `/${orgSlug}/events`, icon: CalendarDays, show: true },
    { title: 'Pengaturan', href: `/${orgSlug}/settings`, icon: Settings, show: true },
  ];

  const searchItems: SearchItem[] = [
    ...orgLinks.map((i) => ({ title: i.title, href: i.href, group: orgName, icon: i.icon })),
    ...groups.flatMap((g) => g.items.map((i) => ({ title: i.title, href: i.href, group: event ? `${event.name}${g.label ? ` · ${g.label}` : ''}` : '', icon: i.icon }))),
    ...events.filter((e) => e.id !== event?.id).map((e) => ({ title: e.name, href: `/${orgSlug}/events/${e.id}/overview`, group: 'Event lain', icon: CalendarDays })),
  ];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-3 pb-2 pt-3">
        <OrgSwitcher orgSlug={orgSlug} orgName={orgName} organizations={orgs} />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Navigasi utama">
        <ul className="space-y-0.5">
          {orgLinks.map((item) => (
            <li key={item.href}>
              <NavLink item={item} active={pathname === item.href} />
            </li>
          ))}
        </ul>

        {event && (
          <div className="mt-5">
            <p className="truncate px-2 pb-2 text-[12px] font-semibold text-text" title={event.name}>
              {event.name}
            </p>
            {groups.map((group, gi) => (
              <div key={gi} className={gi > 0 ? 'mt-3' : ''}>
                {group.label && <p className="px-2 pb-1 text-[11px] font-medium text-text-subtle">{group.label}</p>}
                <ul className="space-y-0.5">
                  {group.items.map((item) => (
                    <li key={item.href}>
                      <NavLink item={item} active={isActive(item.href)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>

      <div className="mx-3 mb-3 rounded-xl bg-surface-muted px-3 py-2.5 text-[11.5px] text-text-subtle">
        Masuk sebagai <span className="font-medium text-text-muted">{user.roleLabel}</span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] p-3 lg:block">
        <div className="h-full overflow-hidden rounded-2xl border border-white bg-surface shadow-card">{sidebar}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[rgb(28_25_23/0.45)] animate-fade-in" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-lg animate-pop-in">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-2 top-3 z-10 rounded-md p-2 text-text-muted hover:bg-surface-sunken"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="h-full pt-1">{sidebar}</div>
          </aside>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-2 bg-bg/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-bg/70 sm:px-5 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu"
            className="-ml-1 rounded-md p-1.5 text-text hover:bg-surface-muted lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1 text-[13px]">
            <Link href={`/${orgSlug}/events`} className="hidden truncate rounded-md px-1.5 py-1 text-text-muted hover:text-text sm:block">
              {orgName}
            </Link>
            <ChevronRight className="hidden h-3.5 w-3.5 flex-shrink-0 text-text-subtle sm:block" />
            {event ? (
              <EventSwitcher orgSlug={orgSlug} event={event} events={events} canCreate={isOrgManager} />
            ) : (
              <span className="truncate px-1.5 font-medium text-text">{pageTitle}</span>
            )}
            {event && pageTitle && (
              <>
                <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-text-subtle" />
                <span className="truncate px-1.5 text-text-muted">{pageTitle}</span>
              </>
            )}
          </nav>

          <div className="md:w-[300px]">
            <CommandSearch items={searchItems} />
          </div>
          <NotificationBell />
          <UserMenu user={user} orgSlug={orgSlug} />
        </header>

        <OfflineBanner />

        <main className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-6">{children}</main>
      </div>
    </div>
  );
}
