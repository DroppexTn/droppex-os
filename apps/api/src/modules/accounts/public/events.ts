/**
 * Événements publiés par le module `accounts` (DAT §9, `module.objet.action_au_passé`), dans la
 * transaction de l'action, avec le même nom que l'audit. Seul ce fichier est lu par les autres
 * modules qui voudraient y réagir.
 */
export const ACCOUNT_EVENTS = {
  created: 'accounts.account.created',
  updated: 'accounts.account.updated',
  disabled: 'accounts.account.disabled',
  enabled: 'accounts.account.enabled',
  offerChanged: 'accounts.account.offer_changed',
  deleted: 'accounts.account.deleted',
  pickupAddressReplaced: 'accounts.pickup_address.replaced',
  documentAdded: 'accounts.document.added',
  documentRemoved: 'accounts.document.removed',
} as const;

export type AccountEventType = (typeof ACCOUNT_EVENTS)[keyof typeof ACCOUNT_EVENTS];

/** Événements des sous-comptes (boutiques) d'un compte Pro (DS-04 §10.1, décision n° 104). */
export const SUB_ACCOUNT_EVENTS = {
  created: 'accounts.sub_account.created',
  updated: 'accounts.sub_account.updated',
  deleted: 'accounts.sub_account.deleted',
} as const;

export type SubAccountEventType = (typeof SUB_ACCOUNT_EVENTS)[keyof typeof SUB_ACCOUNT_EVENTS];

/**
 * Contenu commun (version 1) : de quoi prévenir les bons écrans, jamais de donnée personnelle.
 * `previous` porte l'agence et le commercial d'avant quand l'action les a changés, pour prévenir
 * aussi ceux qui perdent le compte de vue.
 */
export type AccountChangedPayload = {
  accountId: string;
  branchId: string;
  salesRepId: string | null;
  previous?: { branchId: string; salesRepId: string | null };
};

/**
 * Contenu (version 1) d'un événement de boutique : de quoi prévenir les écrans du personnel (agence,
 * commercial responsable) et ceux du compte client ; jamais de donnée personnelle.
 */
export type SubAccountChangedPayload = {
  subAccountId: string;
  accountId: string;
  branchId: string;
  salesRepId: string | null;
};
