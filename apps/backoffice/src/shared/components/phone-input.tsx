import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentProps } from 'react';
import { localPhoneDigits } from '@/shared/phone/phone';

/**
 * Numéro tunisien à 8 chiffres derrière l'indicatif +216. Un numéro collé avec espaces, points,
 * tirets ou son indicatif (« 98 450 123 », « +216 98450123 ») est ramené à ses 8 chiffres au lieu
 * d'être coupé par la longueur maximale du champ.
 */
export function PhoneInput({ className, onChange, ...props }: ComponentProps<typeof Input>) {
  return (
    <div dir="ltr" className="flex">
      <span className="inline-flex h-10 items-center rounded-s-xl border border-e-0 border-input bg-muted px-3 text-sm text-muted-foreground">
        +216
      </span>
      <Input
        {...props}
        onChange={(event) => {
          event.target.value = localPhoneDigits(event.target.value);
          onChange?.(event);
        }}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        placeholder="98450123"
        className={cn('rounded-s-none', className)}
      />
    </div>
  );
}
