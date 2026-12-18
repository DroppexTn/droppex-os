import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentProps } from 'react';
import { localPhoneDigits } from '@/shared/phone/phone';
import { ADDON_FIELD_CLASS, ADDON_INPUT_CLASS, ADDON_LABEL_CLASS } from './addon-field';

/**
 * Numéro tunisien à 8 chiffres derrière l'indicatif +216. Un numéro collé avec espaces, points,
 * tirets ou son indicatif (« 98 450 123 », « +216 98450123 ») est ramené à ses 8 chiffres ; toute
 * autre saisie est réduite aux chiffres, 8 au plus. Pas de `maxLength` natif : il couperait le
 * collage avant ce nettoyage. Le cadre et l'anneau de focus entourent l'indicatif et le numéro.
 */
export function PhoneInput({ className, onChange, ...props }: ComponentProps<typeof Input>) {
  return (
    <div dir="ltr" className={ADDON_FIELD_CLASS}>
      <span className={cn(ADDON_LABEL_CLASS, 'border-e')}>+216</span>
      <Input
        {...props}
        onChange={(event) => {
          event.target.value = localPhoneDigits(event.target.value);
          onChange?.(event);
        }}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        className={cn(ADDON_INPUT_CLASS, className)}
      />
    </div>
  );
}
