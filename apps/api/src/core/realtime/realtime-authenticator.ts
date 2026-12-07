import type { Socket } from 'socket.io';

type Handshake = Socket['handshake'];

/** Résultat de l'authentification d'une connexion : les salles que le serveur lui attribue. */
export interface RealtimeIdentity {
  rooms: string[];
}

export interface RealtimeAuthenticator {
  /** `null` : connexion refusée. */
  authenticate(handshake: Handshake): Promise<RealtimeIdentity | null>;
}

export const REALTIME_AUTHENTICATOR = Symbol('REALTIME_AUTHENTICATOR');

/**
 * En attendant le module `identity` (DAT §10) : toute connexion est refusée.
 * Le module `identity` remplacera ce fournisseur (jeton -> droits -> salles).
 */
export const denyAllAuthenticator: RealtimeAuthenticator = {
  authenticate: async () => null,
};
