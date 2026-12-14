'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Search } from 'lucide-react';
import { cn } from '@/components/ui/kit';

export interface SearchItem {
  title: string;
  href: string;
  group: string;
  icon?: React.ElementType;
}

/** Header search: jump to any page or event with the keyboard ("/" or Ctrl/⌘+K). */
export function CommandSearch({ items }: { items: SearchItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? items.filter((i) => `${i.title} ${i.group}`.toLowerCase().includes(term)) : items;
  }, [items, q]);

  const go = (item?: SearchItem) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  let lastGroup = '';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-9 items-center justify-center gap-2.5 rounded-xl text-text-muted md:h-10 md:w-full md:justify-start md:border md:border-white md:bg-surface md:px-3 md:shadow-sm text-left text-[13.5px] transition-shadow md:text-text-subtle md:hover:shadow-card"
        aria-label="Cari halaman atau event"
      >
        <Search className="h-4 w-4 text-text-muted" />
        <span className="hidden flex-1 truncate md:inline">Cari halaman atau event</span>
        <kbd className="hidden h-6 min-w-6 items-center justify-center rounded-md bg-surface-sunken px-1.5 font-mono text-[11px] text-text-muted md:inline-flex">/</kbd>
      </button>

      {open &&
        createPortal(
        <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]">
          <div className="absolute inset-0 bg-[rgb(20_22_40/0.35)] backdrop-blur-[2px] animate-fade-in" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Cari" className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-surface shadow-lg animate-pop-in">
            <div className="flex items-center gap-2.5 border-b border-border-subtle px-4">
              <Search className="h-4 w-4 text-text-muted" />
              <input
                ref={inputRef}
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                placeholder="Ketik nama halaman atau event…"
                className="h-12 flex-1 bg-transparent text-[14px] text-text outline-none placeholder:text-text-subtle"
                aria-label="Kata kunci"
              />
              <kbd className="kbd">Esc</kbd>
            </div>
            <ul className="max-h-[360px] overflow-y-auto p-2" role="listbox">
              {results.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-text-subtle">Tidak ada hasil untuk &ldquo;{q}&rdquo;</li>}
              {results.map((item, i) => {
                const Icon = item.icon;
                const header = item.group !== lastGroup;
                lastGroup = item.group;
                return (
                  <React.Fragment key={item.href + item.title}>
                    {header && <li className="px-3 pb-1 pt-2.5 text-[11px] font-medium text-text-subtle">{item.group}</li>}
                    <li role="option" aria-selected={i === active}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={() => go(item)}
                        className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px]', i === active ? 'bg-surface-sunken text-text' : 'text-text-muted')}
                      >
                        {Icon && <Icon className="h-4 w-4 flex-shrink-0" />}
                        <span className="flex-1 truncate">{item.title}</span>
                        {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-text-subtle" />}
                      </button>
                    </li>
                  </React.Fragment>
                );
              })}
            </ul>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
