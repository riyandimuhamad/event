'use client';

import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { Avatar, Button, apiRequest, formatDate } from '@/components/ui/kit';

interface CommentRow {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; fullName: string };
}

/** Discussion thread bound to one API endpoint (GET list, POST { body }). */
export function CommentThread({ endpoint, currentUserId }: { endpoint: string; currentUserId: string }) {
  const [items, setItems] = useState<CommentRow[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setItems(null);
    apiRequest<CommentRow[]>(endpoint)
      .then((rows) => alive && setItems(rows))
      .catch((err) => alive && setError((err as Error).message));
    return () => {
      alive = false;
    };
  }, [endpoint]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      const row = await apiRequest<CommentRow>(endpoint, { method: 'POST', body: JSON.stringify({ body: text }) });
      setItems((prev) => [...(prev || []), row]);
      setText('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <h3 className="text-[13px] font-medium text-text">Diskusi</h3>
      {items === null && !error ? (
        <p className="mt-2 text-[13px] text-text-subtle">Memuat…</p>
      ) : items && items.length === 0 ? (
        <p className="mt-2 text-[13px] text-text-subtle">Belum ada komentar.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {(items || []).map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <Avatar name={c.author.fullName} size={26} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-text-muted">
                  <span className="font-medium text-text">{c.author.id === currentUserId ? 'Anda' : c.author.fullName}</span> ·{' '}
                  {formatDate(c.createdAt, true)}
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-[13px] text-text">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          className="input flex-1"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis komentar…"
          maxLength={2000}
          aria-label="Komentar"
        />
        <Button type="submit" loading={sending} disabled={!text.trim()} icon={<Send className="h-3.5 w-3.5" />} aria-label="Kirim komentar" />
      </form>
    </div>
  );
}
