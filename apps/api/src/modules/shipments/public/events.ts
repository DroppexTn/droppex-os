/**
 * Événements publiés par le module `shipments` (DAT §9, `module.objet.action_au_passé`), dans la
 * transaction de l'action, avec le même nom que l'audit. Seul ce fichier est lu par les autres
 * modules qui voudraient y réagir. `shipments.parcel.state_changed` viendra avec les transitions
 * (modules pickup, hub, lastmile…).
 */
export const PARCEL_EVENTS = {
  created: 'shipments.parcel.created',
  updated: 'shipments.parcel.updated',
  deleted: 'shipments.parcel.deleted',
} as const;

export type ParcelEventType = (typeof PARCEL_EVENTS)[keyof typeof PARCEL_EVENTS];

/**
 * Contenu (version 1) : de quoi prévenir les écrans du compte (portail) et, plus tard, ceux de
 * l'agence ; identifiants seulement, jamais de donnée personnelle (DAT §9).
 */
export type ParcelChangedPayload = {
  parcelId: string;
  ref: string;
  accountId: string;
  subAccountId: string | null;
  branchId: string | null;
  state: string;
};
