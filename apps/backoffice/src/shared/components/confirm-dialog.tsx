import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@droppex/ui/components/alert-dialog';
import { Button } from '@droppex/ui/components/button';
import { Spinner } from '@droppex/ui/components/spinner';
import { cn } from '@droppex/ui/lib/utils';
import { AlertTriangleIcon, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ProblemAlert } from './states';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Rappelle l'objet concerné (guide UI/UX §6.7 : actions sensibles) */
  description: ReactNode;
  /** Le bouton reprend le verbe de l'action */
  confirmLabel: string;
  pendingLabel: string;
  destructive?: boolean;
  icon?: LucideIcon;
  /** Action ; une erreur reste affichée dans la fenêtre */
  onConfirm: () => Promise<unknown>;
  onReload?: () => void;
  /** Bouton de confirmation bloqué tant qu'une condition n'est pas remplie (code recopié…) */
  confirmDisabled?: boolean;
  /** Issue proposée sous l'erreur (autre manière de faire l'action) */
  errorAction?: (error: unknown) => ReactNode;
  children?: ReactNode;
}

/**
 * Confirmation d'une action sensible : focus initial sur « Annuler », en-tête rouge pour une
 * action destructive, erreur affichée dans la fenêtre (guide UI/UX §6.7).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  destructive,
  icon: Icon = AlertTriangleIcon,
  onConfirm,
  onReload,
  confirmDisabled,
  errorAction,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const change = (next: boolean) => {
    if (pending) return;
    if (!next) setError(null);
    onOpenChange(next);
  };

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={change}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader className="sm:place-items-start sm:text-start">
          <span
            className={cn(
              'mb-1 flex size-11 items-center justify-center rounded-xl',
              destructive ? 'bg-destructive/10 text-destructive' : 'bg-muted text-foreground',
            )}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error !== null && <ProblemAlert error={error} onReload={onReload} />}
        {error !== null && errorAction?.(error)}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t('ui:actions.cancel')}</AlertDialogCancel>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending || confirmDisabled}
            aria-busy={pending || undefined}
            onClick={() => void confirm()}
          >
            {pending && <Spinner />}
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
