'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Field, apiRequest } from '@/components/ui/kit';

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  invalid?: boolean;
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
        aria-invalid={invalid || undefined}
        required
        className="input pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-text-subtle hover:text-text"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-danger/20 bg-danger-subtle px-3 py-2.5 text-[13px] text-danger">
      {message}
    </div>
  );
}

function ForgotPasswordHint() {
  const [open, setOpen] = useState(false);
  return (
    <div className="-mt-2 text-[12.5px]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="font-medium text-text-muted hover:text-text" aria-expanded={open}>
        Lupa kata sandi?
      </button>
      {open && (
        <p className="mt-1.5 rounded-md border border-border bg-surface-muted px-3 py-2 text-text-muted">
          Minta Owner atau Admin EO Anda mengatur ulang kata sandi di Pengaturan › Tim. Anda akan menerima kata sandi
          sementara untuk masuk, lalu bisa menggantinya di Akun saya.
        </p>
      )}
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, next: params.get('next') || undefined }),
      });
      router.replace(data.redirectTo);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Email">
        {(id) => (
          <input
            id={id}
            type="email"
            inputMode="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
          />
        )}
      </Field>
      <Field label="Kata sandi">
        {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="current-password" invalid={!!error} />}
      </Field>
      <ForgotPasswordHint />
      <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
        Masuk
      </Button>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) return setError('Kata sandi minimal 8 karakter');
    if (form.password !== form.confirm) return setError('Konfirmasi kata sandi tidak sama');
    setLoading(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName: form.fullName, email: form.email, password: form.password }),
      });
      router.replace(data.redirectTo);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Nama lengkap">
        {(id) => <input id={id} autoComplete="name" autoFocus required value={form.fullName} onChange={set('fullName')} className="input" />}
      </Field>
      <Field label="Email">
        {(id) => <input id={id} type="email" autoComplete="email" required value={form.email} onChange={set('email')} className="input" />}
      </Field>
      <Field label="Kata sandi" hint="Minimal 8 karakter.">
        {(id) => <PasswordInput id={id} value={form.password} onChange={(v) => setForm({ ...form, password: v })} autoComplete="new-password" />}
      </Field>
      <Field label="Ulangi kata sandi">
        {(id) => <PasswordInput id={id} value={form.confirm} onChange={(v) => setForm({ ...form, confirm: v })} autoComplete="new-password" />}
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
        Buat akun
      </Button>
    </form>
  );
}

export function CreateOrganizationForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>('/api/v1/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, description: description || undefined }),
      });
      router.replace(data.redirectTo);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <FormError message={error} />
      <Field label="Nama event organizer" hint="Nama perusahaan atau tim penyelenggara. Bisa diubah nanti.">
        {(id) => <input id={id} autoFocus required value={name} onChange={(e) => setName(e.target.value)} className="input" />}
      </Field>
      <Field label="Deskripsi singkat" hint="Opsional.">
        {(id) => <textarea id={id} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="input" />}
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
        Buat organisasi
      </Button>
    </form>
  );
}

export function LogoutLink({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
        router.replace('/login');
        router.refresh();
      }}
    >
      Keluar
    </button>
  );
}
