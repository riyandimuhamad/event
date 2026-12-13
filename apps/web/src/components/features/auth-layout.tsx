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
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#161514] p-10 text-white lg:flex">
        <Link href="/" aria-label="EventOps">
          <Logo inverted />
        </Link>
        <div className="max-w-md">
          <h2 className="text-[28px] font-semibold leading-tight tracking-tight">
            Operasional event, dari persiapan sampai laporan akhir.
          </h2>
          <ul className="mt-8 space-y-3.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3 text-[14px] text-white/75">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[rgb(var(--accent-on-dark))]" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/40">© {new Date().getFullYear()} EventOps</p>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -right-40 h-[420px] w-[420px] rounded-full border border-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-[260px] w-[260px] rounded-full border border-white/[0.06]"
        />
      </aside>

      <section className="flex flex-col px-5 py-8 sm:px-10">
        <div className="lg:hidden">
          <Link href="/" aria-label="EventOps">
            <Logo />
          </Link>
        </div>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[24px] font-semibold tracking-tight text-text">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-text-muted">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-sm text-text-muted">{footer}</div>}
        </div>
      </section>
    </main>
  );
}
