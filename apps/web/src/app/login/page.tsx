import React, { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUserId } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { AuthLogo, LoginForm } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Masuk · EventOps' };

export default async function LoginPage() {
  const userId = getSessionUserId();
  if (userId) {
    redirect(await landingPathFor(userId));
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-[400px]">
        <AuthLogo />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Masuk ke EventOps</h1>
        <p className="mt-1 text-sm text-text-muted">
          Belum punya akun?{' '}
          <Link href="/register" className="text-accent font-medium hover:underline">
            Daftarkan organisasi Anda
          </Link>
        </p>
        <div className="mt-6">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
