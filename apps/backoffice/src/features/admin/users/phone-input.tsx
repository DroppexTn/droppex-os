import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Téléphone tunisien : préfixe +216 fixe et 8 chiffres (guide UI/UX §6.2). */
export function PhoneInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <div dir="ltr" className="flex">
      <span className="inline-flex h-10 items-center rounded-s-xl border border-e-0 border-input bg-muted px-3 text-sm text-muted-foreground">
        +216
      </span>
      <Input
        {...props}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        maxLength={8}
        placeholder="98450123"
        className={cn('rounded-s-none', className)}
      />
    </div>
  );
}
