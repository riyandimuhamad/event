'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Button, Field, apiRequest } from '@/components/ui/kit';

const DEMO_PASSWORD = 'demo1234';

const DEMO_ACCOUNTS = [
  { email: 'owner@eventops.local', name: 'Bambang Riyandi', role: 'Owner EO', note: 'Akses penuh' },
  { email: 'eventmanager@eventops.local', name: 'Siti Rahma', role: 'Event Manager', note: 'Operasional event' },
  { email: 'head.logistik@eventops.local', name: 'Dewi Lestari', role: 'Kepala Divisi Logistik', note: 'Approval kebutuhan' },
  { email: 'committee@eventops.local', name: 'Doni Firmansyah', role: 'Panitia Acara', note: 'Ajukan kebutuhan' },
  { email: 'volunteer@eventops.local', name: 'Anisa Putri', role: 'Relawan', note: 'Akses terbatas' },
];

export function AuthLogo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-text">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white text-[13px] font-bold">
        EO
      </span>
      <span className="text-[15px] font-semibold tracking-tight">EventOps</span>
    </Link>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        className="input pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-text-subtle hover:text-text"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent, override?: { email: string; password: string }) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(override || { email, password }),
      });
      const target = next && next.startsWith('/') && !next.startsWith('//') ? next : data.redirectTo;
      router.replace(target);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email">
          {(id) => (
            <input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="nama@organisasi.id"
              required
              className="input"
            />
          )}
        </Field>
        <Field label="Password">
          {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="current-password" />}
        </Field>
        {error && (
          <p className="rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
          Masuk
        </Button>
      </form>

      <div>
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <span className="h-px flex-1 bg-border" />
          Coba dengan akun demo
          <span className="h-px flex-1 bg-border" />
        </div>
        <ul className="mt-3 divide-y divide-border-subtle rounded-xl border border-border overflow-hidden">
          {DEMO_ACCOUNTS.map((acc) => (
            <li key={acc.email}>
              <button
                type="button"
                disabled={loading}
                onClick={(e) => {
                  setEmail(acc.email);
                  setPassword(DEMO_PASSWORD);
                  submit(e, { email: acc.email, password: DEMO_PASSWORD });
                }}
                className="group flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-surface-muted disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-text truncate">{acc.role}</span>
                  <span className="block text-xs text-text-muted truncate">
                    {acc.name} · {acc.note}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-text-subtle group-hover:text-accent flex-shrink-0" />
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-text-muted">
          Semua akun demo memakai password <code className="font-mono text-text">{DEMO_PASSWORD}</code>.
        </p>
      </div>
    </div>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: '', organizationName: '', email: '', password: '' });
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) {
      setError({ field: 'password', message: 'Password minimal 8 karakter' });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError({ field: json.error?.details?.field, message: json.error?.message || 'Pendaftaran gagal' });
        setLoading(false);
        return;
      }
      router.replace(json.data.redirectTo);
      router.refresh();
    } catch {
      setError({ message: 'Tidak dapat terhubung ke server' });
      setLoading(false);
    }
  };

  const fieldError = (f: string) => (error?.field === f ? error.message : undefined);

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Nama lengkap" error={fieldError('fullName')}>
        {(id) => <input id={id} value={form.fullName} onChange={set('fullName')} autoComplete="name" required className="input" />}
      </Field>
      <Field label="Nama organisasi / EO" error={fieldError('organizationName')} hint="Anda akan menjadi Owner organisasi ini.">
        {(id) => (
          <input
            id={id}
            value={form.organizationName}
            onChange={set('organizationName')}
            autoComplete="organization"
            placeholder="Contoh: Nusantara Creative"
            required
            className="input"
          />
        )}
      </Field>
      <Field label="Email kerja" error={fieldError('email')}>
        {(id) => <input id={id} type="email" value={form.email} onChange={set('email')} autoComplete="email" required className="input" />}
      </Field>
      <Field label="Password" error={fieldError('password')} hint="Minimal 8 karakter.">
        {(id) => (
          <PasswordInput
            id={id}
            value={form.password}
            onChange={(v) => setForm((f) => ({ ...f, password: v }))}
            autoComplete="new-password"
          />
        )}
      </Field>
      {error && !error.field && (
        <p className="rounded-lg bg-danger-subtle px-3 py-2 text-[13px] text-danger" role="alert">
          {error.message}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
        Buat akun
      </Button>
    </form>
  );
}
