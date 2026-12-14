'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe } from 'lucide-react';
import { Button, Field, Modal, apiRequest, cn } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

/** Public volunteer sign-up link with an open/close switch, for event managers. */
export function RegistrationPanel({
  orgSlug,
  eventId,
  initialOpen,
  initialNote,
}: {
  orgSlug: string;
  eventId: string;
  initialOpen: boolean;
  initialNote: string | null;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(initialOpen);
  const [note, setNote] = useState(initialNote || '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/daftar/${eventId}`;

  const save = async (nextOpen: boolean, nextNote = note) => {
    setSaving(true);
    try {
      const res = await apiRequest<{ registrationOpen: boolean; registrationNote: string | null }>(
        `/api/v1/events/${eventId}/registration?orgSlug=${orgSlug}`,
        { method: 'PATCH', body: JSON.stringify({ open: nextOpen, note: nextNote || null }) }
      );
      setOpen(res.registrationOpen);
      setNote(res.registrationNote || '');
      setEditing(false);
      toast.success(res.registrationOpen ? 'Pendaftaran dibuka' : 'Pendaftaran ditutup');
    } catch (err) {
      toast.error('Gagal menyimpan', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard?.writeText(link).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={cn('card flex flex-col gap-3 p-4 sm:flex-row sm:items-center', open && 'border-success/30')}>
      <div className={cn('flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg', open ? 'bg-success-subtle text-success' : 'bg-surface-muted text-text-muted')}>
        <Globe className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium text-text">
          Pendaftaran online {open ? <span className="text-success">dibuka</span> : <span className="text-text-muted">ditutup</span>}
        </p>
        {open ? (
          <p className="truncate text-[12.5px] text-text-muted">
            Bagikan <span className="font-mono text-text">{link.replace(/^https?:\/\//, '')}</span>. Pendaftar masuk sebagai &ldquo;Menunggu seleksi&rdquo;.
          </p>
        ) : (
          <p className="text-[12.5px] text-text-muted">Buka supaya calon volunteer bisa mendaftar sendiri lewat tautan publik.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {open && (
          <>
            <Button size="sm" icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} onClick={copy}>
              {copied ? 'Tersalin' : 'Salin tautan'}
            </Button>
            <a href={`/daftar/${eventId}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12.5px] text-text-muted hover:bg-surface-muted hover:text-text">
              <ExternalLink className="h-3.5 w-3.5" /> Lihat
            </a>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Atur pesan
            </Button>
          </>
        )}
        <Button size="sm" variant={open ? 'secondary' : 'primary'} loading={saving && !editing} onClick={() => save(!open)}>
          {open ? 'Tutup pendaftaran' : 'Buka pendaftaran'}
        </Button>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Pesan di halaman pendaftaran"
        footer={
          <>
            <Button onClick={() => setEditing(false)}>Batal</Button>
            <Button variant="primary" loading={saving} onClick={() => save(open, note)}>
              Simpan
            </Button>
          </>
        }
      >
        <Field label="Pesan untuk calon volunteer" hint="Contoh: syarat usia, tanggal briefing wajib, fasilitas yang didapat.">
          {(id) => <textarea id={id} className="input min-h-[110px]" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}
        </Field>
      </Modal>
    </div>
  );
}
