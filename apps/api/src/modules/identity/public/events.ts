/**
 * Événements publiés par le module `identity` (DAT §9, `module.objet.action_au_passé`), dans la
 * transaction de l'action. Seul ce fichier est lu par les autres modules qui voudraient y réagir.
 */

/** Collaborateurs d'un compte client (équipe Pro, DS-04 §3, décision n° 106) */
export const TEAM_EVENTS = {
  created: 'identity.team_member.created',
  updated: 'identity.team_member.updated',
  deleted: 'identity.team_member.deleted',
} as const;

export type TeamEventType = (typeof TEAM_EVENTS)[keyof typeof TEAM_EVENTS];

/** Contenu (version 1) : de quoi prévenir les écrans du compte client ; jamais de donnée personnelle. */
export type TeamMemberChangedPayload = {
  userId: string;
  accountId: string;
};
