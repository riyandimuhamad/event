/** Button styles shared by <Button> (client) and links styled as buttons in server components. */
import { cn } from '@/lib/format';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white border border-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_6px_14px_-6px_rgb(67_56_202/0.55)] hover:bg-accent-hover',
  secondary: 'bg-surface text-text border border-border shadow-sm hover:bg-surface-muted',
  ghost: 'bg-transparent text-text-muted hover:text-text hover:bg-surface-sunken border border-transparent',
  danger: 'bg-surface text-danger border border-border shadow-sm hover:bg-danger-subtle hover:border-danger/30',
  success: 'bg-success text-white border border-transparent hover:brightness-95',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-[13.5px] gap-2 rounded-[10px]',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center font-medium whitespace-nowrap transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className
  );
}

