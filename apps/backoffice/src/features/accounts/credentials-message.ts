import type { Account } from '@droppex/api-client';
import { PORTAL_URL } from '@/shared/config';
import { i18n } from '@/shared/i18n';

/**
 * Message d'accès du propriétaire d'un compte client, prêt à envoyer (décision n° 70) : en
 * français, langue des messages aux clients (décision n° 47), avec le lien du portail.
 */
export function credentialsMessage(account: Account, password: string): string {
  return i18n.getFixedT('fr', 'accounts')('credentials.message', {
    name: account.ownerName,
    business: account.businessName,
    identifier: account.email,
    password,
    url: `${PORTAL_URL}/login`,
    interpolation: { escapeValue: false },
  });
}
