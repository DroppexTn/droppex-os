import { currencyLabel, type Language } from '@droppex/i18n';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ADDON_FIELD_CLASS, ADDON_INPUT_CLASS, ADDON_LABEL_CLASS } from './addon-field';

/**
 * Montant en dinars à 3 décimales au plus (« 7,500 »), l'unité affichée après le champ. La
 * conversion en millimes entiers se fait par `parseAmountToMillimes` (`shared/money.ts`).
 */
export function MoneyInput({ className, ...props }: ComponentProps<typeof Input>) {
  const { i18n } = useTranslation();
  return (
    <div dir="ltr" className={ADDON_FIELD_CLASS}>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,000"
        className={cn(ADDON_INPUT_CLASS, 'text-end tabular-nums', className)}
      />
      <span className={cn(ADDON_LABEL_CLASS, 'border-s')}>
        {currencyLabel(i18n.language as Language)}
      </span>
    </div>
  );
}
