import { DomainError, type FieldProblem } from '../../../core/errors/domain-error.js';
import type {
  DocumentKind,
  DocumentProblem,
  LegalIdentityProblem,
  PrepaidProblem,
  RibProblem,
} from './account-rules.js';

const DOCUMENT_MESSAGES: Record<DocumentProblem, string> = {
  ACCOUNT_DOCUMENT_REQUIRED: 'Au moins une pièce de cette catégorie est obligatoire',
  ACCOUNT_DOCUMENT_LIMIT: 'Trop d’images dans cette catégorie',
};

const LEGAL_MESSAGES: Record<LegalIdentityProblem, string> = {
  ACCOUNT_CIN_REQUIRED: 'CIN obligatoire pour une personne physique',
  ACCOUNT_BIRTH_DATE_REQUIRED: 'Date de naissance obligatoire pour une personne physique',
  ACCOUNT_UNDERAGE: 'L’expéditeur doit avoir 18 ans révolus',
  ACCOUNT_RNE_REQUIRED: 'RNE obligatoire pour une personne morale',
};

const RIB_MESSAGES: Record<RibProblem, string> = {
  ACCOUNT_RIB_REQUIRED: 'RIB obligatoire pour un reversement par virement',
  ACCOUNT_RIB_INVALID: 'RIB invalide : 20 chiffres et clé correcte',
};

const PREPAID_MESSAGES: Record<PrepaidProblem, string> = {
  ACCOUNT_PREPAID_BALANCE_REQUIRED: 'Nombre de livraisons du pack obligatoire en Pack Prépayé',
};

/** Erreurs du module `accounts` (codes stables, traduits dans `@droppex/i18n` errors.json). */
export const AccountErrors = {
  /** Pièces légales (décisions n° 73 et 74) : le premier problème donne le code, tous dans `errors[]` */
  legalIdentity: (problems: { path: string; code: LegalIdentityProblem }[]) =>
    new DomainError(
      problems[0]!.code,
      422,
      LEGAL_MESSAGES[problems[0]!.code],
      problems.map((p) => ({ path: p.path, code: p.code, message: LEGAL_MESSAGES[p.code] })),
    ),
  /** RIB (décision n° 91), sur le champ `rib` */
  rib: (problem: { path: string; code: RibProblem }) =>
    new DomainError(problem.code, 422, RIB_MESSAGES[problem.code], [
      { path: problem.path, code: problem.code, message: RIB_MESSAGES[problem.code] },
    ]),
  /** Pack Prépayé (DS-07 §3.1, décision n° 97), sur le champ `prepaidBalance` */
  prepaid: (problem: { path: string; code: PrepaidProblem }) =>
    new DomainError(problem.code, 422, PREPAID_MESSAGES[problem.code], [
      { path: problem.path, code: problem.code, message: PREPAID_MESSAGES[problem.code] },
    ]),
  /**
   * Pièces jointes (décisions n° 88 et 91) : le premier problème donne le code ; chaque détail
   * nomme la catégorie dans son chemin (`documents.CIN`, `documents.PATENTE_RNE`).
   */
  documents: (problems: { code: DocumentProblem; kind: DocumentKind }[]) =>
    new DomainError(
      problems[0]!.code,
      422,
      DOCUMENT_MESSAGES[problems[0]!.code],
      problems.map((p) => ({
        path: `documents.${p.kind}`,
        code: p.code,
        message: DOCUMENT_MESSAGES[p.code],
      })),
    ),
  /** Décision n° 93 : responsable à choisir par un utilisateur à `accounts` Validation */
  salesRepRequired: () =>
    new DomainError('ACCOUNT_SALES_REP_REQUIRED', 422, 'Commercial responsable obligatoire', [
      {
        path: 'salesRepId',
        code: 'ACCOUNT_SALES_REP_REQUIRED',
        message: 'Commercial responsable obligatoire',
      },
    ]),
  /** Décision n° 93 : inconnu, inactif, sans `accounts` Édition ou hors de l'agence du compte */
  salesRepNotEligible: () =>
    new DomainError(
      'ACCOUNT_SALES_REP_NOT_ELIGIBLE',
      422,
      'Ce commercial ne peut pas suivre un compte de cette agence',
      [
        {
          path: 'salesRepId',
          code: 'ACCOUNT_SALES_REP_NOT_ELIGIBLE',
          message: 'Ce commercial ne peut pas suivre un compte de cette agence',
        },
      ],
    ),
  /** Décision n° 93 : choisir ou changer le responsable demande `accounts` Validation */
  salesRepForbidden: () =>
    new DomainError(
      'ACCOUNT_SALES_REP_FORBIDDEN',
      403,
      'Seul un responsable à Validation choisit le commercial du compte',
    ),
  branchNotFound: () =>
    new DomainError('BRANCH_NOT_FOUND', 422, 'Agence inconnue ou archivée', [
      { path: 'branchId', code: 'BRANCH_NOT_FOUND', message: 'Agence inconnue ou archivée' },
    ]),
  delegationNotFound: (path: string) =>
    new DomainError('DELEGATION_NOT_FOUND', 422, 'Délégation inconnue ou archivée', [
      { path, code: 'DELEGATION_NOT_FOUND', message: 'Délégation inconnue ou archivée' },
    ]),
  delegationMismatch: () =>
    new DomainError(
      'ACCOUNT_DELEGATION_MISMATCH',
      422,
      'La délégation n’appartient pas au gouvernorat choisi',
      [
        {
          path: 'delegationId',
          code: 'ACCOUNT_DELEGATION_MISMATCH',
          message: 'La délégation n’appartient pas au gouvernorat choisi',
        },
      ],
    ),
  /** Côté marchand (DAT §10) : aucun compte client non supprimé dans le périmètre `ACCOUNT` de l'utilisateur */
  accountNotFound: () =>
    new DomainError('ACCOUNT_NOT_FOUND', 404, 'Aucun compte client rattaché à cet accès'),
  /** Boutique inconnue, supprimée, d'un autre compte ou hors affectation (DS-04 §3.1 ligne 9) */
  subAccountNotFound: () => new DomainError('SUB_ACCOUNT_NOT_FOUND', 404, 'Boutique introuvable'),
  /** Décision n° 104 : nom commercial unique dans le compte, sans tenir compte de la casse */
  subAccountNameTaken: () =>
    new DomainError('SUB_ACCOUNT_NAME_TAKEN', 409, 'Une boutique de ce compte porte déjà ce nom', [
      {
        path: 'businessName',
        code: 'SUB_ACCOUNT_NAME_TAKEN',
        message: 'Une boutique de ce compte porte déjà ce nom',
      },
    ]),
  /** DS-03 §1.1, décision n° 105 : écriture réservée à l'offre Pro ; en Lite, les boutiques sont gelées */
  subAccountsRequirePro: () =>
    new DomainError(
      'SUB_ACCOUNTS_REQUIRE_PRO',
      409,
      'Les boutiques sont réservées à l’offre Pro Sender',
    ),
  /** Erreur d'`identity` dont les champs `phone` deviennent `phone1` (identifiant du compte) */
  renamePhoneField: (error: DomainError) =>
    new DomainError(
      error.code,
      error.status,
      error.message,
      error.errors?.map((e): FieldProblem => (e.path === 'phone' ? { ...e, path: 'phone1' } : e)),
      error.headers,
    ),
} as const;
