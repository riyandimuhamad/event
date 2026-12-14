'use client';

import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Button, Field } from '@/components/ui/kit';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

export function VolunteerSignupForm({ eventId, divisions }: { eventId: string; divisions: Array<{ id: string; name: string }> }) {
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', shirtSize: '', divisionId: '', motivation: '', website: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ code: string } | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/public/events/${eventId}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, shirtSize: form.shirtSize || null, divisionId: form.divisionId || null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Pendaftaran gagal');
      setDone({ code: json.data.code });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="py-4 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
        <h3 className="mt-3 text-[16px] font-semibold text-text">Pendaftaran terkirim</h3>
        <p className="mt-1 text-[13px] text-text-muted">Terima kasih, {form.fullName.split(' ')[0]}. Panitia akan meninjau dan menghubungi Anda.</p>
        <p className="mt-4 text-[12px] text-text-muted">Nomor pendaftaran</p>
        <p className="num text-[20px] font-semibold tracking-wide text-text">{done.code}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate={false}>
      <Field label="Nama lengkap" required className="sm:col-span-2">
        {(id) => <input id={id} className="input" value={form.fullName} onChange={set('fullName')} autoComplete="name" required minLength={3} />}
      </Field>
      <Field label="Email" required>
        {(id) => <input id={id} type="email" className="input" value={form.email} onChange={set('email')} autoComplete="email" required />}
      </Field>
      <Field label="Nomor WhatsApp" required>
        {(id) => <input id={id} type="tel" inputMode="tel" className="input" value={form.phone} onChange={set('phone')} placeholder="0812…" autoComplete="tel" required />}
      </Field>
      {divisions.length > 0 && (
        <Field label="Minat divisi">
          {(id) => (
            <select id={id} className="input" value={form.divisionId} onChange={set('divisionId')}>
              <option value="">Terserah panitia</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label="Ukuran kaos">
        {(id) => (
          <select id={id} className="input" value={form.shirtSize} onChange={set('shirtSize')}>
            <option value="">Pilih ukuran</option>
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Kenapa ingin bergabung?" className="sm:col-span-2">
        {(id) => <textarea id={id} className="input min-h-[80px]" value={form.motivation} onChange={set('motivation')} maxLength={500} />}
      </Field>
      {/* Honeypot: hidden from people, filled by bots. */}
      <input type="text" name="website" value={form.website} onChange={set('website')} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      {error && <p className="rounded-md bg-danger-subtle px-3 py-2 text-[13px] text-danger sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" loading={saving} className="w-full">
          Kirim pendaftaran
        </Button>
        <p className="mt-2 text-center text-[11.5px] text-text-subtle">Data Anda hanya dipakai panitia event ini.</p>
      </div>
    </form>
  );
}
