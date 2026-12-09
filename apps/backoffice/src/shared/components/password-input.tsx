import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { useState, type ComponentProps, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

/** Mot de passe avec bouton afficher / masquer et avertissement de verrouillage des majuscules. */
export function PasswordInput({ className, onKeyUp, ...props }: ComponentProps<typeof Input>) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const watchCaps = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
    onKeyUp?.(event);
  };
  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          {...props}
          type={visible ? 'text' : 'password'}
          className={cn('pe-11', className)}
          onKeyUp={watchCaps}
          onBlur={(event) => {
            setCapsLock(false);
            props.onBlur?.(event);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute end-1 top-1"
          aria-label={visible ? t('ui:password.hide') : t('ui:password.show')}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
        </Button>
      </div>
      {capsLock && (
        <p className="text-xs font-medium text-warning" role="status">
          {t('ui:password.capsLock')}
        </p>
      )}
    </div>
  );
}
