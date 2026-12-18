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
    // Sans X-Droppex-Client : application « web » (portail), cookie droppex_refresh (décision n° 52)
  });
  // Message manqué pendant une coupure : tout recharger (DAT §9)
  realtime.io.on('reconnect', () => void queryClient.invalidateQueries());
}

/** La langue du profil s'applique si le portail la propose (fr, en, ar ; décision n° 45). */
async function applyProfileLanguage(me: Me): Promise<void> {
  const languages: readonly string[] = APP_LANGUAGES[APP_NAME];
  if (languages.includes(me.locale) && i18n.language !== me.locale) {
    await changeLanguage(me.locale as Language);
  }
}

export type StartSessionResult = 'ok' | 'clients-only';

/** Publics admis sur le portail (DAT §13) : marchands Lite et Pro, gérants et agents d'Office. */
const PORTAL_AUDIENCES: ReadonlySet<Me['audience']> = new Set(['MERCHANT', 'OFFICE']);

/**
 * Ouvre la session avec un jeton d'accès (après mot de passe et code de vérification) : lit le
 * profil, ferme la session d'un compte du personnel ou d'un livreur (le portail est réservé aux
 * clients ; le refus par le serveur est une question ouverte), applique la langue, ouvre le temps réel.
 */
export async function startSession(accessToken: string): Promise<StartSessionResult> {
  setSession({ accessToken, notice: null });
  const me = await queryClient.fetchQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: ({ signal }) => authProfile({ signal }),
    staleTime: 0,
  });
  // Miroir de la décision n° 52 : le serveur accepte encore ces comptes sur le portail (question ouverte)
  if (!PORTAL_AUDIENCES.has(me.audience)) {
    await endSession('CLIENTS_ONLY', { callServer: true });
    return 'clients-only';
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
