import Link from 'next/link';
import { LogoMark } from '@/components/ui/logo';
import { buttonClass } from '@/components/ui/button-class';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-6 text-center">
      <LogoMark size={36} />
      <p className="mt-8 text-[12px] font-medium tracking-wide text-text-subtle num">404</p>
      <h1 className="mt-1 text-xl font-semibold text-text">Halaman tidak ditemukan</h1>
      <p className="mt-2 max-w-sm text-[13.5px] text-text-muted">
        Alamatnya salah, datanya sudah dihapus, atau akun Anda tidak punya akses ke halaman ini.
      </p>
      <Link href="/" className={buttonClass('secondary', 'md', 'mt-6')}>
        Kembali ke beranda
      </Link>
    </main>
  );
}
