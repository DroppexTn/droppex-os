import { Label } from '@droppex/ui/components/label';
import { cn } from '@droppex/ui/lib/utils';
import { AlertCircleIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Propriétés d'accessibilité à poser sur le champ (guide UI/UX §6.2, §10) */
export interface FieldControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby'?: string;
  'aria-required'?: boolean;
}

interface FieldProps {
  label: ReactNode;
  required?: boolean;
  /** Mention « (facultatif) » */
  optional?: boolean;
  help?: ReactNode;
  error?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** Libellé au-dessus, champ, aide, puis erreur (guide UI/UX §6.2). */
export function Field({ label, required, optional, help, error, className, children }: FieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, helpId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="gap-1 text-xs font-semibold">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden>
            *
          </span>
        )}
        {optional && (
          <span className="font-normal text-muted-foreground">{t('ui:form.optional')}</span>
        )}
      </Label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy,
        'aria-required': required || undefined,
      })}
      {help && (
        <p id={helpId} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-center gap-1 text-xs text-destructive">
          <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

/** Groupe de champs sans contrôle unique (cases, boutons radio) : légende accessible */
export function FieldSet({
  legend,
  required,
  help,
  error,
  className,
  children,
}: {
  legend: ReactNode;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset
      className={cn('space-y-2', className)}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-invalid={Boolean(error) || undefined}
    >
      <legend className="mb-1.5 text-xs font-semibold">
        {legend}
        {required && (
          <span className="text-destructive" aria-hidden>
            {' '}
            *
          </span>
        )}
      </legend>
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
      {children}
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1 text-xs text-destructive">
          <AlertCircleIcon className="size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </fieldset>
  );
}
