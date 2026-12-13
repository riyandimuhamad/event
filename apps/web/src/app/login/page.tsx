import React, { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUserId } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { AuthLayout } from '@/components/features/auth-layout';
import { LoginForm } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Masuk · EventOps' };

export default async function LoginPage() {
  const userId = getSessionUserId();
  if (userId) redirect(await landingPathFor(userId));

  return (
    <AuthLayout
      title="Masuk"
      subtitle="Masuk dengan email dan kata sandi akun Anda."
      footer={
        <>
          Belum punya akun?{' '}
          <Link href="/register" className="font-medium text-accent hover:underline">
            Daftar
          </Link>
        </>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
