import { Button } from '@droppex/ui/components/button';
import { Spinner } from '@droppex/ui/components/spinner';
import type { ComponentProps, ReactNode } from 'react';

/**
 * Bouton d'envoi (guide UI/UX §6.1) : désactivé pendant l'envoi, l'indicateur remplace
 * l'icône et le libellé devient « Création… ».
 */
export function SubmitButton({
  pending,
  pendingLabel,
  icon,
  children,
  disabled,
  ...props
}: ComponentProps<typeof Button> & {
  pending: boolean;
  pendingLabel: string;
  icon?: ReactNode;
}) {
  return (
    <Button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? <Spinner /> : icon}
      {pending ? pendingLabel : children}
    </Button>
  );
}
