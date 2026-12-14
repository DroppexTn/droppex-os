import { cn } from '@droppex/ui/lib/utils';
import type { ReactNode } from 'react';

/** Code ou référence en police à chasse fixe, isolé du sens de lecture (guide UI/UX §3.4, §9). */
export function CodeText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={cn('font-mono text-[0.8125rem] tracking-tight', className)}>
      {children}
    </bdi>
  );
}
