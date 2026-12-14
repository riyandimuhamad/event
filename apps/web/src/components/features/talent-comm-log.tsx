'use client';

import React, { useState } from 'react';
import { Mail, MessageCircle, Phone, Users } from 'lucide-react';
import { Button, Field, Modal, Segmented, apiRequest, formatDate } from '@/components/ui/kit';
import { useToast } from '@/components/ui/Toast';

export interface CommRow {
  id: string;
  channel: 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'IN_PERSON';
  summary: string;
  occurredAt: string;
}

export const CHANNELS: Record<CommRow['channel'], { label: string; icon: React.ElementType }> = {
  WHATSAPP: { label: 'WhatsApp', icon: MessageCircle },
  PHONE: { label: 'Telepon', icon: Phone },
  EMAIL: { label: 'Email', icon: Mail },
  IN_PERSON: { label: 'Tatap muka', icon: Users },
};

/** Contact history with a talent's management: what was agreed, when, and through which channel. */
export function TalentCommLog({
  open,
  onClose,
  talent,
  qs,
  canWrite,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  talent: { id: string; name: string; communications: CommRow[] } | null;
  qs: string;
  canWrite: boolean;
  onAdded: (row: CommRow) => void;
}) {
  const toast = useToast();
  const [channel, setChannel] = useState<CommRow['channel']>('WHATSAPP');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!talent) return;
    setSaving(true);
    try {
      const row = await apiRequest<CommRow>(`/api/v1/talents/${talent.id}/communications?${qs}`, {
        method: 'POST',
        body: JSON.stringify({ channel, summary }),
      });
      onAdded(row);
      setSummary('');
      toast.success('Komunikasi dicatat');
    } catch (err) {
      toast.error('Gagal mencatat', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Komunikasi · ${talent?.name || ''}`} description="Riwayat kontak dengan manajemen talent." size="lg">
      {canWrite && (
        <form onSubmit={submit} className="mb-5 space-y-3 rounded-lg border border-border bg-surface-muted/50 p-3">
          <Segmented
            value={channel}
            onChange={setChannel}
            items={(Object.keys(CHANNELS) as CommRow['channel'][]).map((c) => ({ value: c, label: CHANNELS[c].label }))}
          />
          <Field label="Ringkasan">
            {(id) => (
              <textarea
                id={id}
                className="input min-h-[72px]"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Contoh: Manajer konfirmasi soundcheck jam 15.00, minta 2 monitor tambahan."
                required
                minLength={3}
              />
            )}
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Catat
            </Button>
          </div>
        </form>
      )}
      {!talent || talent.communications.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-text-subtle">Belum ada catatan komunikasi.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-border pl-5">
          {talent.communications.map((c) => {
            const Icon = CHANNELS[c.channel]?.icon || MessageCircle;
            return (
              <li key={c.id} className="relative">
                <span className="absolute -left-[29px] top-0 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-border bg-surface text-text-muted">
                  <Icon className="h-2.5 w-2.5" />
                </span>
                <p className="text-[12px] text-text-muted">
                  {CHANNELS[c.channel]?.label} · {formatDate(c.occurredAt, true)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-[13px] text-text">{c.summary}</p>
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}
