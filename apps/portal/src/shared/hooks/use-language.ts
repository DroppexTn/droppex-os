import { authLocale, type Me } from '@droppex/api-client';
import type { Language } from '@droppex/i18n';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ME_QUERY_KEY } from '../auth/session';
import { useSession } from '../auth/session-store';
import { problemMessage } from '../errors';
import { changeLanguage } from '../i18n';

/**
 * Change la langue de l'interface et, une fois connecté, celle du profil (`PATCH /me/locale`,
 * décision n° 45) : les e-mails et l'appareil suivant la reprennent.
 */
export function useLanguageChange() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const authenticated = useSession((state) => state.status === 'authenticated');
  const mutation = useMutation({
    mutationFn: (locale: Language) => authLocale({ locale }),
    onSuccess: (_data, locale) =>
      queryClient.setQueryData<Me>(ME_QUERY_KEY, (me) => (me ? { ...me, locale } : me)),
    onError: (error) => toast.error(problemMessage(t, error)),
  });
  return async (language: Language) => {
    await changeLanguage(language);
    if (authenticated) mutation.mutate(language);
  };
}
