import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUserId } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { AuthLayout } from '@/components/features/auth-layout';
import { RegisterForm } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Daftar · EventOps' };

export default async function RegisterPage() {
  const userId = getSessionUserId();
  if (userId) redirect(await landingPathFor(userId));

  return (
    <AuthLayout
      title="Buat akun"
      subtitle="Setelah mendaftar, Anda bisa membuat organisasi EO atau bergabung dengan tim yang mengundang email Anda."
      footer={
        <>
          Sudah punya akun?{' '}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Masuk
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}
