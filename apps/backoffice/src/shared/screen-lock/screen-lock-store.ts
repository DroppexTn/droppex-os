import { getAuthProfileQueryKey, type Me, screenLockLock } from '@droppex/api-client';
import { create } from 'zustand';
import { queryClient } from '../api/query-client';

/**
 * Verrouillage de l'écran (décision n° 101). Le verrou ne touche ni le jeton ni la session : la page
 * reste montée sous l'écran de verrouillage, requêtes, envois et temps réel continuent.
 *
 * - Le drapeau `droppex.backoffice.lock` (identifiant de l'utilisateur) est partagé par les onglets :
 *   l'événement `storage` verrouille et déverrouille tous les onglets ensemble.
 * - Le serveur note aussi la session verrouillée (`POST /me/screen-lock/lock`) : recharger la page ou
 *   vider le stockage ne déverrouille pas (`me.screenLock.locked`).
 */
export const LOCK_STORAGE_KEY = 'droppex.backoffice.lock';
/** Fin de session décidée depuis l'écran verrouillé : les autres onglets se ferment aussi. */
export const LOCK_ENDED_STORAGE_KEY = 'droppex.backoffice.lock-ended';

interface ScreenLockState {
  locked: boolean;
}

export const useScreenLock = create<ScreenLockState>()(() => ({ locked: false }));

const currentMe = () => queryClient.getQueryData<Me>(getAuthProfileQueryKey());

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // stockage bloqué : le serveur garde l'état
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // stockage bloqué : l'onglet courant et le serveur restent à jour
  }
}

/** Élément qui avait le focus avant le verrouillage, rendu au déverrouillage. */
let focusBeforeLock: HTMLElement | null = null;

function show(locked: boolean): void {
  if (useScreenLock.getState().locked === locked) return;
  if (locked && document.activeElement instanceof HTMLElement) {
    focusBeforeLock = document.activeElement;
  }
  useScreenLock.setState({ locked });
  if (!locked) {
    const target = focusBeforeLock;
    focusBeforeLock = null;
    if (target?.isConnected) queueMicrotask(() => target.focus({ preventScroll: true }));
  }
}

/** Vrai si la personne a activé le verrouillage (sinon les actions rapides la renvoient à Mon compte). */
export function screenLockEnabled(me: Me | undefined = currentMe()): boolean {
  return me?.screenLock.enabled ?? false;
}

/**
 * Verrouille l'écran tout de suite, puis le note sur le serveur sans attendre (réseau coupé : le
 * verrou reste local, rétabli au prochain démarrage par le drapeau du poste).
 */
export function lockScreen(): boolean {
  const me = currentMe();
  if (!me || !screenLockEnabled(me)) return false;
  writeStorage(LOCK_STORAGE_KEY, me.id);
  show(true);
  void screenLockLock().catch(() => undefined);
  return true;
}

/** Après un PIN juste : tous les onglets se déverrouillent. */
export function markUnlocked(): void {
  writeStorage(LOCK_STORAGE_KEY, null);
  show(false);
}

/**
 * Au démarrage de la session : verrouillé si le serveur le dit ou si le poste l'a noté pour la même
 * personne (verrou posé hors réseau). Un drapeau d'une autre personne est effacé.
 */
export function restoreLock(me: Me): void {
  const stored = readStorage(LOCK_STORAGE_KEY);
  if (stored && stored !== me.id) writeStorage(LOCK_STORAGE_KEY, null);
  const locked = me.screenLock.enabled && (me.screenLock.locked || stored === me.id);
  if (locked && !me.screenLock.locked) void screenLockLock().catch(() => undefined);
  if (locked) writeStorage(LOCK_STORAGE_KEY, me.id);
  show(locked);
}

/**
 * Fin de session : l'écran de verrouillage disparaît avec elle. Le drapeau du poste n'est effacé que
 * par un déverrouillage ou une fin de session décidée depuis l'écran verrouillé (`broadcastEnd`), pour
 * ne jamais découvrir l'écran des autres onglets.
 */
export function resetLock(broadcastEnd?: LockEndReason): void {
  focusBeforeLock = null;
  useScreenLock.setState({ locked: false });
  if (broadcastEnd) {
    writeStorage(LOCK_STORAGE_KEY, null);
    // L'heure rend chaque valeur différente : l'événement part même si la raison est la même
    writeStorage(LOCK_ENDED_STORAGE_KEY, `${broadcastEnd}:${Date.now()}`);
  }
}

/** Raisons d'une fin de session décidée depuis l'écran verrouillé. */
export type LockEndReason = 'SIGNED_OUT' | 'SCREEN_LOCK_SIGNED_OUT';

/**
 * Synchronise les onglets du même poste (événement `storage`, émis dans les autres onglets seulement).
 * `onEnded` ferme la session de cet onglet quand un autre l'a fermée depuis l'écran verrouillé.
 */
export function listenScreenLockAcrossTabs(onEnded: (reason: LockEndReason) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === LOCK_ENDED_STORAGE_KEY && event.newValue) {
      onEnded(event.newValue.startsWith('SIGNED_OUT:') ? 'SIGNED_OUT' : 'SCREEN_LOCK_SIGNED_OUT');
      return;
    }
    if (event.key !== LOCK_STORAGE_KEY) return;
    const me = currentMe();
    if (!me) return;
    if (event.newValue === me.id) show(true);
    else if (event.newValue === null) show(false);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
