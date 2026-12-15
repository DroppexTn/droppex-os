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
