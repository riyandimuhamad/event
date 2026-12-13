import React from 'react';
import Link from 'next/link';
import {
  ClipboardList,
  Users,
  QrCode,
  UtensilsCrossed,
  Truck,
  Wallet,
  ArrowRight,
} from 'lucide-react';
import { getSessionUserId } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';

const MODULES = [
  {
    icon: ClipboardList,
    title: 'Kebutuhan antar-divisi',
    body: 'Divisi mengajukan barang atau bantuan ke divisi lain. Kepala divisi tujuan menyetujui, dan setiap perubahan status tercatat.',
  },
  {
    icon: Users,
    title: 'Panitia & relawan',
    body: 'Pendaftaran, seleksi, penempatan divisi, dan shift. Impor dari Google Form lewat CSV.',
  },
  {
    icon: QrCode,
    title: 'Check-in hari H',
    body: 'Scan kode ID card atau ketik kode relawan. Check-in ganda ditolak otomatis dengan jam check-in pertama.',
  },
  {
    icon: UtensilsCrossed,
    title: 'Distribusi konsumsi',
    body: 'Jatah makan per slot hanya untuk relawan yang sudah hadir. Satu orang, satu porsi per slot.',
  },
  {
    icon: Truck,
    title: 'Vendor, talent, sponsor',
    body: 'Pesanan vendor dan kru, jadwal tampil talent, serta paket dan deliverable sponsor dalam satu tempat.',
  },
  {
    icon: Wallet,
    title: 'Fee & sertifikat',
    body: 'Pencairan honor dengan bukti transfer dan nomor sertifikat unik untuk setiap panitia dan relawan.',
  },
];

const PHASES = [
  { label: 'Pra-event', items: ['Struktur divisi', 'Rekrutmen relawan', 'Stok kaos & ID card', 'Pengadaan ke vendor'] },
  { label: 'Hari H', items: ['Check-in per shift', 'Distribusi makan', 'Rundown talent', 'Mode offline'] },
  { label: 'Pasca-event', items: ['Pencairan fee', 'Sertifikat', 'Riwayat audit', 'Laporan kehadiran'] },
];

export default async function HomePage() {
  const userId = getSessionUserId();
  const dashboardHref = userId ? await landingPathFor(userId) : null;

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white text-[13px] font-bold">
              EO
            </span>
            <span className="text-[15px] font-semibold tracking-tight">EventOps</span>
          </Link>
          <nav className="flex items-center gap-2">
            {dashboardHref ? (
              <Link
                href={dashboardHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-white hover:bg-accent-hover"
              >
                Buka dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-text hover:bg-surface-muted">
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-9 items-center rounded-lg bg-accent px-3.5 text-sm font-medium text-white hover:bg-accent-hover"
                >
                  Daftar
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-14 sm:pt-24 sm:pb-20">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-accent">Untuk event organizer</p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-semibold tracking-tight text-text leading-[1.1]">
              Operasional event dari persiapan sampai laporan akhir.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-text-muted leading-relaxed">
              EventOps menyatukan divisi, panitia, relawan, vendor, talent, dan sponsor. Tim tahu siapa mengerjakan apa,
              dan Anda melihat kesiapan event tanpa menunggu rekap di grup chat.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href={dashboardHref || '/login'}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-[15px] font-medium text-white hover:bg-accent-hover"
              >
                {dashboardHref ? 'Buka dashboard' : 'Coba dengan akun demo'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              {!dashboardHref && (
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center rounded-lg border border-border px-5 text-[15px] font-medium text-text hover:bg-surface-muted"
                >
                  Daftarkan organisasi
                </Link>
              )}
            </div>
          </div>
        </section>

        <section className="border-t border-border bg-bg">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
            <h2 className="text-xl font-semibold tracking-tight">Modul yang dipakai tim setiap hari</h2>
            <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map(({ icon: Icon, title, body }) => (
                <div key={title} className="bg-surface p-6">
                  <Icon className="w-5 h-5 text-accent" />
                  <h3 className="mt-4 text-[15px] font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm text-text-muted leading-relaxed">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
            <h2 className="text-xl font-semibold tracking-tight">Mengikuti siklus event</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {PHASES.map((phase, i) => (
                <div key={phase.label}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-subtle text-xs font-semibold text-accent">
                      {i + 1}
                    </span>
                    <span className="font-semibold">{phase.label}</span>
                  </div>
                  <ul className="mt-4 space-y-2 border-l border-border pl-5 text-sm text-text-muted">
                    {phase.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 sm:px-6 py-6 text-xs text-text-muted sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} EventOps</span>
          <span>Data tiap organisasi terpisah dan setiap perubahan tercatat di audit log.</span>
        </div>
      </footer>
    </div>
  );
}
