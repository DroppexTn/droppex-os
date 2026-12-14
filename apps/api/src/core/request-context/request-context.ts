import type { Principal } from '../auth/principal.js';

/**
 * Contexte de la requête en cours, porté par nestjs-cls (DAT §6) : l'utilisateur et ses périmètres,
 * l'empreinte de l'adresse IP. Lu par l'audit, le filtre de périmètre et la transaction.
 */
export interface RequestContextStore {
  principal?: Principal;
  /** HMAC de l'adresse IP (jamais l'adresse en clair, DAT §11) */
  ipHash?: string;
}

export const CONTEXT_KEYS = {
  principal: 'principal',
  ipHash: 'ipHash',
} as const satisfies Record<keyof RequestContextStore, keyof RequestContextStore>;
