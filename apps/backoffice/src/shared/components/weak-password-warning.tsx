import { TriangleAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { passwordReasons, type PasswordHint } from '@/shared/forms/password-hints';

/**
 * Avertissement d'un mot de passe faible, permis par le compte (décision n° 60) : il n'empêche pas
 * l'enregistrement, d'où `role="status"` et non une alerte.
 */
export function WeakPasswordWarning({
  hints,
  recommendedLength,
}: {
  hints: readonly PasswordHint[];
  recommendedLength: number;
}) {
  const { t } = useTranslation('ui');
  if (hints.length === 0) return null;
  const reasons = passwordReasons(t, hints, recommendedLength);
  return (
    <p
      role="status"
      className="flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning/5 px-2.5 py-1.5 text-xs text-foreground"
    >
      <TriangleAlertIcon className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
      <span>
        <span className="font-medium text-warning">{t('weakPassword.title')}</span>{' '}
        {t('weakPassword.detail', { reasons })}
      </span>
    </p>
  );
}
