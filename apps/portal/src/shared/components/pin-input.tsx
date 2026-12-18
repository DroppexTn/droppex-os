import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import type { Ref } from 'react';
import type { FieldControlProps } from './field';

export const PIN_LENGTH = 4;
const DIGITS = '^\\d*$';

/**
 * Code PIN de 4 chiffres masqués (décision n° 101) : clavier numérique sur mobile, cases de 48 px
 * (44 px minimum au toucher), chiffres affichés en points.
 */
export function PinInput({
  value,
  onChange,
  onBlur,
  onComplete,
  name,
  inputRef,
  disabled,
  ...control
}: Partial<FieldControlProps> & {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Appelé au 4e chiffre (passer au champ suivant) */
  onComplete?: (value: string) => void;
  name?: string;
  inputRef?: Ref<HTMLInputElement>;
  disabled?: boolean;
}) {
  return (
    <InputOTP
      {...control}
      ref={inputRef}
      name={name}
      maxLength={PIN_LENGTH}
      // Pas de gestionnaire de mots de passe pour un PIN : sinon le champ caché déborde de 40 px
      pushPasswordManagerStrategy="none"
      pattern={DIGITS}
      inputMode="numeric"
      autoComplete="off"
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onComplete={onComplete}
      disabled={disabled}
    >
      <InputOTPGroup dir="ltr" className="gap-2">
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <InputOTPSlot
            key={index}
            index={index}
            masked
            aria-invalid={control['aria-invalid']}
            className="size-12 rounded-xl border-s first:rounded-xl last:rounded-xl"
          />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
