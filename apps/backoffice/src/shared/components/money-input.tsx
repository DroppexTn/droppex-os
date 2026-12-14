import { currencyLabel, type Language } from '@droppex/i18n';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Montant en dinars à 3 décimales au plus (« 7,500 »), l'unité affichée après le champ. La
 * conversion en millimes entiers se fait par `parseAmountToMillimes` (`shared/money.ts`).
 */
export function MoneyInput({ className, ...props }: ComponentProps<typeof Input>) {
  const { i18n } = useTranslation();
  return (
    <div dir="ltr" className="flex">
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,000"
        className={cn('rounded-e-none text-end tabular-nums', className)}
      />
      <span className="inline-flex h-10 items-center rounded-e-xl border border-s-0 border-input bg-muted px-3 text-sm text-muted-foreground">
        {currencyLabel(i18n.language as Language)}
      </span>
    </div>
  );
}
