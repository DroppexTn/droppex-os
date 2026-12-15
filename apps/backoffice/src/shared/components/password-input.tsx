import { Button } from '@droppex/ui/components/button';
import { Input } from '@droppex/ui/components/input';
import { cn } from '@droppex/ui/lib/utils';
import { EyeIcon, EyeOffIcon, WandSparklesIcon } from 'lucide-react';
import { useState, type ComponentProps, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { generatePassword } from '@/shared/forms/generate-password';
import { Hint } from './hint';

/**
 * Mot de passe avec bouton afficher / masquer et avertissement de verrouillage des majuscules.
 * `onGenerate` ajoute « Générer un mot de passe » (mot de passe provisoire donné par un
 * administrateur) : le mot de passe généré est affiché et copié pour être transmis.
 */
export function PasswordInput({
  className,
  onKeyUp,
  onGenerate,
  ...props
}: ComponentProps<typeof Input> & { onGenerate?: (password: string) => void }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const watchCaps = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
    onKeyUp?.(event);
  };
  const generate = async () => {
    const password = generatePassword();
    onGenerate?.(password);
    setVisible(true);
    try {
      await navigator.clipboard.writeText(password);
      toast.success(t('ui:password.generatedCopied'));
    } catch {
      // Presse-papiers refusé (contexte non sécurisé, permission) : le mot de passe reste affiché
      toast.success(t('ui:password.generated'));
    }
  };
  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          {...props}
          type={visible ? 'text' : 'password'}
          className={cn(onGenerate ? 'pe-20' : 'pe-11', visible && 'font-mono', className)}
          onKeyUp={watchCaps}
          onBlur={(event) => {
            setCapsLock(false);
            props.onBlur?.(event);
          }}
        />
        <div className="absolute inset-y-0 end-1 flex items-center gap-0.5">
          {onGenerate && (
            <Hint label={t('ui:password.generate')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="relative max-md:after:absolute max-md:after:-inset-1.5"
                aria-label={t('ui:password.generate')}
                disabled={props.disabled}
                onClick={() => void generate()}
              >
                <WandSparklesIcon aria-hidden />
              </Button>
            </Hint>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="relative max-md:after:absolute max-md:after:-inset-1.5"
            aria-label={visible ? t('ui:password.hide') : t('ui:password.show')}
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
          </Button>
        </div>
      </div>
      {capsLock && (
        <p className="text-xs font-medium text-warning" role="status">
          {t('ui:password.capsLock')}
        </p>
      )}
    </div>
  );
}
