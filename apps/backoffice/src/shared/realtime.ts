import { io } from 'socket.io-client';
import { API_URL } from './config';

/**
 * Connexion temps réel (DAT §9). Ouverte après la connexion de l'utilisateur, jamais au
 * chargement : le serveur refuse tout client non identifié (`AUTH_REQUIRED`). Un message ne
 * contient qu'un identifiant, un état et une version : il sert à recharger les données par l'API,
 * et tout est rechargé à la reconnexion (un message manqué n'est jamais un problème).
 */
export const realtime = io(API_URL, {
  transports: ['websocket'],
  autoConnect: false,
});

/** Ouvre (ou garde ouverte) la connexion avec le jeton d'accès courant. */
export function connectRealtime(token: string): void {
  realtime.auth = { token };
  if (!realtime.connected) realtime.connect();
}

/** Jeton renouvelé : utilisé à la prochaine reconnexion. */
export function updateRealtimeToken(token: string): void {
  realtime.auth = { token };
}

export function disconnectRealtime(): void {
  realtime.disconnect();
}
