/** Button styles shared by <Button> (client) and links styled as buttons in server components. */
import { cn } from '@/lib/format';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white border border-accent-hover/40 shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(28_25_23/0.12)] hover:bg-accent-hover',
  secondary: 'bg-surface text-text border border-border-strong/80 shadow-xs hover:bg-surface-muted hover:border-border-strong',
  ghost: 'bg-transparent text-text-muted hover:text-text hover:bg-surface-muted border border-transparent',
  danger: 'bg-surface text-danger border border-border-strong/80 shadow-xs hover:bg-danger-subtle hover:border-danger/30',
  success: 'bg-success text-white border border-transparent hover:brightness-95',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-[13.5px] gap-2',
  lg: 'h-10 px-4 text-sm gap-2',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className
  );
}

