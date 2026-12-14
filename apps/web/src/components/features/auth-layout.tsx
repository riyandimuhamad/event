import React from 'react';
import Link from 'next/link';
import { Logo } from '@/components/ui/logo';

const POINTS = [
  'Divisi, panitia, dan volunteer dalam satu tempat',
  'Kebutuhan antar-divisi dengan alur persetujuan',
  'Check-in dan konsumsi Hari H, tetap jalan saat offline',
  'Fee dan sertifikat dengan bukti yang tercatat',
];

/** Two-column auth layout: product panel on large screens, form on the right. */
export function AuthLayout({ title, subtitle, children, footer }: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-bg p-3 lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-3">
      <aside className="relative hidden flex-col justify-between overflow-hidden rounded-[22px] bg-ink p-10 text-white shadow-card lg:flex">
        <Link href="/" aria-label="EventOps">
          <Logo inverted />
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-[30px] font-semibold leading-tight tracking-tight">
            Operasional event, dari persiapan sampai laporan akhir.
          </h2>
          <ul className="mt-8 space-y-2.5">
            {POINTS.map((p) => (
              <li
                key={p}
                className="flex items-center gap-3 rounded-xl bg-white/[0.06] px-4 py-3 text-[13.5px] text-white/80 ring-1 ring-white/[0.06]"
              >
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[rgb(var(--accent))]">
                  <svg viewBox="0 0 16 16" className="h-3 w-3" aria-hidden="true">
                    <path d="m4 8.5 2.5 2.5L12 5.5" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/40">© {new Date().getFullYear()} EventOps</p>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-32 h-[380px] w-[380px] rounded-full bg-[rgb(var(--accent))] opacity-25 blur-[90px]"
        />
      </aside>

      <section className="flex min-h-[calc(100vh-24px)] flex-col px-2 py-5 sm:px-8">
        <div className="lg:hidden">
          <Link href="/" aria-label="EventOps">
            <Logo />
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-8">
          <div className="rounded-[22px] border border-white bg-surface p-6 shadow-card sm:p-9">
            <h1 className="text-[26px] font-semibold tracking-tight text-text">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-text-muted">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
          {footer && <div className="mt-5 text-center text-sm text-text-muted">{footer}</div>}
        </div>
      </section>
    </main>
  );
}
