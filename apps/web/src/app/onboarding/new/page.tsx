import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth/session';
import { AuthLayout } from '@/components/features/auth-layout';
import { CreateOrganizationForm } from '@/components/features/auth-form';

export const metadata: Metadata = { title: 'Organisasi baru · EventOps' };

/** For users who already belong to an organization and want to start another one. */
export default async function NewOrganizationPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  const back = user.memberships[0] ? `/${user.memberships[0].organization.slug}/events` : '/onboarding';

  return (
    <AuthLayout
      title="Organisasi baru"
      subtitle="Anda akan menjadi Owner organisasi ini. Data tiap organisasi terpisah sepenuhnya."
      footer={
        <Link href={back} className="font-medium text-accent hover:underline">
          Batal
        </Link>
      }
    >
      <CreateOrganizationForm />
    </AuthLayout>
  );
}
