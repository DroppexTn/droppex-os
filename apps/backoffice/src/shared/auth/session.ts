import {
  authLogout,
  authProfile,
  authRefresh,
  getAuthProfileQueryKey,
  type Me,
} from '@droppex/api-client';
import { configureApiClient, refreshOnce } from '@droppex/api-client/http';
import { APP_LANGUAGES, type Language } from '@droppex/i18n';
import { queryClient } from '../api/query-client';
import { API_URL } from '../config';
import { APP_NAME, changeLanguage, i18n } from '../i18n';
import { connectRealtime, disconnectRealtime, realtime, updateRealtimeToken } from '../realtime';
import { type LockEndReason, resetLock, restoreLock } from '../screen-lock/screen-lock-store';
import { sessionState, setSession, type SessionNotice } from './session-store';

/** Clé du cache de `GET /me` (droits, périmètre, langue) */
export const ME_QUERY_KEY = getAuthProfileQueryKey();

function applyToken(token: string): void {
  setSession({ accessToken: token });
  updateRealtimeToken(token);
}

/**
 * Renouvelle le jeton d'accès par le cookie (`POST /auth/refresh`, DAT §10). Après un 401, les
 * droits ont pu changer (`auth_version`, décision n° 50) : le profil est relu.
 */
async function refreshSession(): Promise<boolean> {
  try {
    const result = await authRefresh({});
    applyToken(result.accessToken);
    if (sessionState().status === 'authenticated') {
      void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
    }
    return true;
  } catch {
    return false;
  }
}

/** Branche le client de l'API sur la session et la langue ; appelé une fois au démarrage. */
export function setupApiClient(): void {
  configureApiClient({
    baseUrl: API_URL,
    getAccessToken: () => sessionState().accessToken,
    refreshSession,
    getLanguage: () => i18n.language,
    onSessionLost: () => void endSession('SESSION_EXPIRED'),
    // Décision n° 52 : le serveur refuse les comptes hors personnel et pose un cookie à part
    clientApp: 'backoffice',
  });
  // Message manqué pendant une coupure : tout recharger (DAT §9)
  realtime.io.on('reconnect', () => void queryClient.invalidateQueries());
}

/** La langue du profil s'applique si le back-office la propose (fr, en ; décision n° 45). */
async function applyProfileLanguage(me: Me): Promise<void> {
  const languages: readonly string[] = APP_LANGUAGES[APP_NAME];
  if (languages.includes(me.locale) && i18n.language !== me.locale) {
    await changeLanguage(me.locale as Language);
  }
}

export type StartSessionResult = 'ok' | 'staff-only';

/**
 * Ouvre la session avec un jeton d'accès (après mot de passe et code de vérification) : lit le
 * profil, ferme la session d'un compte hors personnel (décision n° 52), applique la langue, ouvre le
 * temps réel.
 */
export async function startSession(accessToken: string): Promise<StartSessionResult> {
  setSession({ accessToken, notice: null });
  const me = await queryClient.fetchQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: ({ signal }) => authProfile({ signal }),
    staleTime: 0,
  });
  // Décision n° 52 : le serveur refuse déjà ces comptes (AUTH_STAFF_ONLY) ; second contrôle ici
  if (me.audience !== 'STAFF') {
    await endSession('STAFF_ONLY', { callServer: true });
    return 'staff-only';
  }
  await applyProfileLanguage(me);
  // Décision n° 101 : un écran verrouillé le reste après un rechargement
  restoreLock(me);
  setSession({ status: 'authenticated' });
  connectRealtime(accessToken);
  return 'ok';
}

/** Au chargement de la page : reprend la session par le cookie, sinon écran de connexion. */
export async function restoreSession(): Promise<void> {
  if (!(await refreshOnce())) {
    setSession({ status: 'anonymous', accessToken: null });
    return;
  }
  try {
    await startSession(sessionState().accessToken ?? '');
  } catch {
    await endSession(null);
  }
}

/**
 * Ferme la session ; `callServer` révoque aussi le jeton de renouvellement côté serveur ;
 * `fromLockScreen` ferme aussi les autres onglets verrouillés (décision n° 101).
 */
export async function endSession(
  notice: SessionNotice | null,
  {
    callServer = false,
    fromLockScreen,
  }: { callServer?: boolean; fromLockScreen?: LockEndReason } = {},
): Promise<void> {
  if (callServer && sessionState().accessToken) await authLogout().catch(() => undefined);
  resetLock(fromLockScreen);
  disconnectRealtime();
  setSession({ status: 'anonymous', accessToken: null, notice });
  queryClient.clear();
}

/** Déconnexion demandée par l'utilisateur */
export function signOut(): Promise<void> {
  return endSession('SIGNED_OUT', { callServer: true });
}
