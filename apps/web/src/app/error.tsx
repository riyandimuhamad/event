'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/kit';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-danger">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-text">Terjadi kesalahan</h1>
      <p className="mt-1.5 max-w-sm text-[13.5px] text-text-muted">
        Halaman ini gagal dimuat. Coba lagi; jika masih gagal, catat kode di bawah dan hubungi admin.
      </p>
      {error.digest && <p className="mt-2 font-mono text-[12px] text-text-subtle">Kode: {error.digest}</p>}
      <Button className="mt-5" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  );
}
