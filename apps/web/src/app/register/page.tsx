import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUserId } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { AuthLogo, RegisterForm } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Daftar · EventOps' };

export default async function RegisterPage() {
  const userId = getSessionUserId();
  if (userId) {
    redirect(await landingPathFor(userId));
  }

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-[400px]">
        <AuthLogo />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Buat akun organisasi</h1>
        <p className="mt-1 text-sm text-text-muted">
          Sudah punya akun?{' '}
          <Link href="/login" className="text-accent font-medium hover:underline">
            Masuk
          </Link>
        </p>
        <div className="mt-6">
          <RegisterForm />
        </div>
      </div>
    </main>
  );
}
