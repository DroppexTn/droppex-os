import { cn } from '@droppex/ui/lib/utils';
import { TruckIcon } from 'lucide-react';
import { initials } from '@/shared/format';

const SIZES = {
  sm: { box: 'size-9 text-xs', badge: 'size-4 [&_svg]:size-2.5' },
  md: { box: 'size-10 text-sm', badge: 'size-[1.125rem] [&_svg]:size-3' },
} as const;

/**
 * Avatar aux initiales d'un compte, même couleur pour tous (orange clair de la marque) ; un livreur
 * porte en plus une pastille camion dans le coin. Décoratif (`aria-hidden`) : le nom et le type sont dits à
 * côté, en texte.
 */
export function UserAvatar({
  name,
  driver = false,
  size = 'sm',
  className,
}: {
  name: string;
  driver?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'flex items-center justify-center rounded-full font-bold tracking-wide select-none',
          SIZES[size].box,
          'bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-300',
        )}
      >
        {initials(name)}
      </span>
      {driver && (
        <span
          className={cn(
            'absolute -end-0.5 -bottom-0.5 flex items-center justify-center rounded-full bg-brand-600 text-white ring-2 ring-card dark:bg-brand-500',
            SIZES[size].badge,
          )}
        >
          <TruckIcon />
        </span>
      )}
    </span>
  );
}
