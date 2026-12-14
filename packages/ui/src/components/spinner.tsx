import { cn } from 'cn';
import { Loader2Icon } from 'lucide-react';

/** Indicateur de chargement ; `label` traduit pour les lecteurs d'écran, sinon décoratif. */
function Spinner({ className, label, ...props }: React.ComponentProps<'svg'> & { label?: string }) {
  return (
    <Loader2Icon
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  );
}

export { Spinner };
