import { existsSync } from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { FcmMessaging } from './push-sender.js';

/**
 * Connexion à Firebase Cloud Messaging à partir du fichier de clé du compte de service.
 * Sans fichier configuré : `null` (notifications désactivées, en développement et dans les tests).
 */
export function createFcmMessaging(credentialsPath: string | undefined): FcmMessaging | null {
  if (!credentialsPath) return null;
  if (!existsSync(credentialsPath))
    throw new Error('GOOGLE_APPLICATION_CREDENTIALS : fichier introuvable');
  const app = getApps()[0] ?? initializeApp({ credential: cert(credentialsPath) });
  return getMessaging(app);
}
