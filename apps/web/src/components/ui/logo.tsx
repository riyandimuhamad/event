import React from 'react';
import { cn } from '@/lib/format';

/** EventOps mark: a calendar tile with a check, drawn as a single shape. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="rgb(var(--accent))" />
      <path d="M9 11.5h14M12 8v3M20 8v3" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path d="m11.5 18.5 3 3 6-6.5" stroke="white" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className={cn('text-[15px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-text')}>EventOps</span>
    </span>
  );
}
