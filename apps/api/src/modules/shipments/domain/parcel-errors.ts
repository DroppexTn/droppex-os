import { DomainError } from '../../../core/errors/domain-error.js';
import type { ParcelProblem } from './parcel-rules.js';

const PROBLEM_MESSAGES: Record<ParcelProblem['code'], string> = {
  PARCEL_SIZE_NOT_ALLOWED: 'Taille non proposée : Petit, Moyen ou Grand (décision n° 112)',
  PARCEL_SERVICE_NOT_AVAILABLE: 'Service pas encore disponible',
  PARCEL_EXCHANGE_DESCRIPTION_REQUIRED:
    'Nature de l’article à récupérer obligatoire en Livraison + échange',
  PARCEL_PRO_FIELD_NOT_ALLOWED: 'Champ réservé à l’offre Pro Sender',
  SUB_ACCOUNT_NOT_FOUND: 'Boutique introuvable',
};

/** Erreurs du module `shipments` (codes stables, traduits dans `@droppex/i18n` errors.json). */
export const ParcelErrors = {
  /** Règles de la création ou de la modification (DS-03 §4.2) : tous les problèmes dans `errors[]` */
  rules: (problems: ParcelProblem[]) =>
    new DomainError(
      problems[0]!.code,
      422,
      PROBLEM_MESSAGES[problems[0]!.code],
      problems.map((p) => ({ path: p.path, code: p.code, message: PROBLEM_MESSAGES[p.code] })),
    ),
  notFound: () => new DomainError('PARCEL_NOT_FOUND', 404, 'Colis introuvable'),
  /** DS-03 §5.1 : seul un brouillon EXCR se modifie ou se supprime */
  notEditable: () =>
    new DomainError('PARCEL_NOT_EDITABLE', 409, 'Colis déjà expédié : seul un brouillon change'),
  goodsTypeNotFound: () =>
    new DomainError('PARCEL_GOODS_TYPE_NOT_FOUND', 422, 'Type de marchandise inconnu', [
      {
        path: 'goodsTypeId',
        code: 'PARCEL_GOODS_TYPE_NOT_FOUND',
        message: 'Type de marchandise inconnu',
      },
    ]),
  delegationNotFound: () =>
    new DomainError('DELEGATION_NOT_FOUND', 422, 'Délégation introuvable', [
      { path: 'delegationId', code: 'DELEGATION_NOT_FOUND', message: 'Délégation introuvable' },
    ]),
  delegationMismatch: () =>
    new DomainError('ACCOUNT_DELEGATION_MISMATCH', 422, 'Délégation d’un autre gouvernorat', [
      {
        path: 'delegationId',
        code: 'ACCOUNT_DELEGATION_MISMATCH',
        message: 'Délégation d’un autre gouvernorat',
      },
    ]),
  /** Décision n° 110 : un compte désactivé n'expédie plus (lecture permise) */
  accountDisabled: () =>
    new DomainError('ACCOUNT_DISABLED', 409, 'Compte désactivé : création de colis suspendue'),
  /** Tirages épuisés (collisions improbables) : à retenter */
  refExhausted: () =>
    new DomainError('PARCEL_REF_EXHAUSTED', 503, 'Référence indisponible, réessayer'),
};
