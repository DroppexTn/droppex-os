import { DomainError } from '../../../../core/errors/domain-error.js';

/** Erreurs de l'équipe Pro (DS-04 §3, décisions n° 106 et 107) ; traduites dans `errors.json`. */
export const TeamErrors = {
  /** Aucun compte client dans le périmètre de l'appelant (ou compte supprimé) */
  accountNotFound: () =>
    new DomainError('ACCOUNT_NOT_FOUND', 404, 'Aucun compte client rattaché à votre accès'),
  /** Décision n° 107 : équipe gelée tant que le compte est en Dropship Lite */
  requiresPro: () =>
    new DomainError(
      'TEAM_REQUIRES_PRO',
      409,
      'L’équipe est réservée à l’offre Pro Sender : le compte est en Dropship Lite',
    ),
  /** Un collaborateur reçoit un des quatre profils de DS-04 §3.1, jamais le profil de gérant */
  roleNotAllowed: () =>
    new DomainError('TEAM_ROLE_NOT_ALLOWED', 422, 'Profil non attribuable à un collaborateur', [
      { path: 'roleId', code: 'TEAM_ROLE_NOT_ALLOWED', message: 'Profil non attribuable' },
    ]),
  /** DS-04 §3.1 ligne 9 : le Comptable voit toutes les boutiques, sans affectation */
  assignmentNotAllowed: () =>
    new DomainError(
      'TEAM_ASSIGNMENT_NOT_ALLOWED',
      422,
      'Ce profil voit toutes les boutiques : aucune affectation possible',
      [
        {
          path: 'subAccountIds',
          code: 'TEAM_ASSIGNMENT_NOT_ALLOWED',
          message: 'Aucune affectation possible',
        },
      ],
    ),
  /** Boutique inconnue, supprimée ou d'un autre compte */
  subAccountNotFound: () =>
    new DomainError('SUB_ACCOUNT_NOT_FOUND', 422, 'Boutique introuvable', [
      { path: 'subAccountIds', code: 'SUB_ACCOUNT_NOT_FOUND', message: 'Boutique introuvable' },
    ]),
  /** Le propriétaire du compte n'est pas géré par l'équipe (accès remis par Droppex, décision n° 70) */
  ownerProtected: () =>
    new DomainError(
      'TEAM_OWNER_PROTECTED',
      403,
      'Le propriétaire du compte ne se gère pas depuis l’équipe',
    ),
} as const;
