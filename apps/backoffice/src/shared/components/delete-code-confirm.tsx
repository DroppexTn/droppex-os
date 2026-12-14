import { InputOTP, InputOTPGroup, InputOTPSlot } from '@droppex/ui/components/input-otp';
import { Label } from '@droppex/ui/components/label';
import { TriangleAlertIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { DELETE_CODE_LENGTH } from '@/shared/hooks/use-delete-code';

const DIGITS = '^\\d+$';

/**
 * Bloc de confirmation d'une suppression (décisions n° 61 et 68) : avertissement « irréversible »,
 * code affiché et champ où le recopier. À placer dans un `ConfirmDialog` avec
 * `confirmDisabled={!matches}` (état fourni par `useDeleteCode`).
 */
export function DeleteCodeConfirm({
  code,
  typed,
  onTypedChange,
}: {
  code: string;
  typed: string;
  onTypedChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const mismatch = typed.length === DELETE_CODE_LENGTH && typed !== code;
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-medium text-destructive">
        <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
        {t('ui:deleteCode.irreversible')}
      </p>
      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <p className="text-sm text-muted-foreground">{t('ui:deleteCode.label')}</p>
        <p
          className="font-mono text-2xl font-semibold tracking-[0.4em] select-none"
          dir="ltr"
          data-testid="delete-code"
        >
          {code}
        </p>
        <Label htmlFor={inputId} className="sr-only">
          {t('ui:deleteCode.input')}
        </Label>
        <InputOTP
          id={inputId}
          maxLength={DELETE_CODE_LENGTH}
          pattern={DIGITS}
          inputMode="numeric"
          autoComplete="off"
          value={typed}
          onChange={onTypedChange}
          aria-label={t('ui:deleteCode.input')}
          aria-invalid={mismatch}
        >
          <InputOTPGroup dir="ltr">
            {Array.from({ length: DELETE_CODE_LENGTH }, (_, index) => (
              <InputOTPSlot key={index} index={index} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {mismatch && (
          <p className="text-xs text-destructive" role="alert">
            {t('ui:deleteCode.mismatch')}
          </p>
        )}
      </div>
    </div>
  );
}
