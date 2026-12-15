import { RadioGroup, RadioGroupItem } from '@droppex/ui/components/radio-group';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentType } from 'react';

export type RadioCardOption<T extends string> = {
  value: T;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  help: string;
  /** Option seule indisponible (son aide dit pourquoi) */
  disabled?: boolean;
};

/** Choix exclusif présenté en cartes (type de comptes, sensibilité, périmètre des comptes) */
export function RadioCards<T extends string>({
  id,
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  id: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly RadioCardOption<T>[];
  disabled?: boolean;
  /** Colonnes de la grille (deux dès 640 px par défaut) */
  className?: string;
}) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => onChange(next as T)}
      disabled={disabled}
      className={cn('grid gap-2', className ?? 'sm:grid-cols-2')}
    >
      {options.map(({ value: option, icon: Icon, label, help, disabled: optionDisabled }) => {
        const off = disabled || optionDisabled;
        return (
          <label
            key={option}
            htmlFor={`${id}-${option}`}
            className={cn(
              'flex min-h-11 items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150',
              off ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-muted/50',
              value === option && 'border-primary ring-2 ring-primary/20',
            )}
          >
            <RadioGroupItem
              id={`${id}-${option}`}
              value={option}
              disabled={optionDisabled}
              className="mt-0.5"
            />
            <span className="space-y-0.5">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Icon className="size-4 text-muted-foreground" aria-hidden />
                {label}
              </span>
              <span className="block text-xs text-muted-foreground">{help}</span>
            </span>
          </label>
        );
      })}
    </RadioGroup>
  );
}
