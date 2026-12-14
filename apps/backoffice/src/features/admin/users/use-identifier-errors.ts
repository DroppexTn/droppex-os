import { useEffect } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

/**
 * E-mail et téléphone vont ensemble (décision n° 50 : l'un ou l'autre) : dès que l'un est rempli,
 * l'erreur « renseigner un e-mail ou un téléphone » quitte les deux champs. Les autres erreurs
 * (e-mail ou téléphone déjà pris) restent sous leur champ.
 */
export function useIdentifierErrors<T extends FieldValues & { email: string; phone: string }>(
  form: UseFormReturn<T>,
  email: string,
  phone: string,
) {
  const { t } = useTranslation('access');
  useEffect(() => {
    if (!email && !phone) return;
    const required = new Set([
      t('users.form.identifierRequired'),
      t('errors:codes.USER_IDENTIFIER_REQUIRED'),
    ]);
    for (const name of ['email', 'phone'] as Path<T>[]) {
      const message = form.getFieldState(name).error?.message;
      if (message && required.has(message)) form.clearErrors(name);
    }
  }, [email, phone, form, t]);
}
