import React from 'react';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth/session';
import { landingPathFor } from '@/lib/auth/landing';
import { AuthLayout } from '@/components/features/auth-layout';
import { CreateOrganizationForm, LogoutLink } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Mulai · EventOps' };

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.memberships.length > 0) redirect(await landingPathFor(user.id));

  return (
    <AuthLayout
      title={`Selamat datang, ${user.fullName.split(' ')[0]}`}
      subtitle="Akun Anda belum tergabung di organisasi mana pun. Buat organisasi EO baru, atau minta pemilik EO menambahkan email Anda ke timnya."
      footer={
        <div className="space-y-3 border-t border-border pt-5">
          <p>
            Diundang sebagai panitia, volunteer, atau mitra? Minta pengelola EO menambahkan{' '}
            <span className="font-medium text-text">{user.email}</span>, lalu muat ulang halaman ini.
          </p>
          <p>
            Bukan akun Anda? <LogoutLink className="font-medium text-accent hover:underline" />
          </p>
        </div>
      }
    >
      <CreateOrganizationForm />
    </AuthLayout>
  );
}
