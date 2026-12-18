import { cn } from '@droppex/ui/lib/utils';
import type { ReactNode } from 'react';

export type PillTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand';

const TONES: Record<PillTone, string> = {
  success: 'border-success/30 bg-success/10 text-success',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  danger: 'border-destructive/30 bg-destructive/10 text-destructive',
  info: 'border-info/30 bg-info/10 text-info',
  neutral: 'border-border bg-muted text-foreground',
  brand:
    'border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-300',
};

/**
 * Pastille d'état (guide UI/UX §6.6) : la couleur n'est jamais le seul signal, toujours une
 * icône ou un texte (principe 8).
 */
export function StatusPill({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: PillTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        // `w-fit` : jamais étirée par une colonne flex (en-tête de carte sur mobile)
        'inline-flex h-6 w-fit items-center gap-1 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
