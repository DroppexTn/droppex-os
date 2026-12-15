import type { Principal } from '../auth/principal.js';

/**
 * Contexte de la requête en cours, porté par nestjs-cls (DAT §6) : l'utilisateur et ses périmètres,
 * l'empreinte de l'adresse IP. Lu par l'audit, le filtre de périmètre et la transaction.
 */
export interface RequestContextStore {
  principal?: Principal;
  /** HMAC de l'adresse IP (jamais l'adresse en clair, DAT §11) */
  ipHash?: string;
  /**
   * Identifiant de corrélation (DAT §9) : un par requête, repris par les événements qu'elle publie
   * et par les tâches qui les traitent, pour suivre une action de bout en bout.
   */
  correlationId?: string;
}

export const CONTEXT_KEYS = {
  principal: 'principal',
  ipHash: 'ipHash',
  correlationId: 'correlationId',
} as const satisfies Record<keyof RequestContextStore, keyof RequestContextStore>;
