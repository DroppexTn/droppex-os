import { DomainError, type FieldProblem } from '../../../../core/errors/domain-error.js';

/** Identifiant de connexion d'un compte (e-mail ou téléphone) */
export type IdentifierField = 'email' | 'phone';

const IDENTIFIER_TAKEN: Record<IdentifierField, FieldProblem> = {
  email: { path: 'email', code: 'USER_EMAIL_TAKEN', message: 'E-mail déjà utilisé' },
  phone: { path: 'phone', code: 'USER_PHONE_TAKEN', message: 'Téléphone déjà utilisé' },
};

/** Erreurs de l'administration des accès (décision n° 50) ; traduites dans `errors.json`. */
export const AccessErrors = {
  /** Garde-fou (2) : pas d'action sur son propre compte par `/admin` */
  self: () =>
    new DomainError('ACCESS_SELF_FORBIDDEN', 403, 'Action impossible sur son propre compte'),
  /** Garde-fou (1) : droits au-delà des siens (DAT §10) */
  beyondRights: (features: readonly string[]) =>
    new DomainError(
      'GRANT_EXCEEDS_OWN_RIGHTS',
      403,
      'Droits supérieurs aux vôtres',
      features.map((feature) => ({
        path: `permissions.${feature}`,
        code: 'EXCEEDS_OWN_LEVEL',
        message: feature,
      })),
    ),
  /** Garde-fou (1) : périmètre plus large que le sien */
  beyondScope: () =>
    new DomainError('SCOPE_EXCEEDS_OWN_SCOPE', 403, 'Périmètre plus large que le vôtre'),
  /** Garde-fou (3) : il reste toujours un Super Admin actif à périmètre global */
  lastSuperAdmin: () =>
    new DomainError('LAST_SUPER_ADMIN', 409, 'Il doit rester au moins un Super Admin actif'),
  /** Garde-fou (4) */
  mfaDisableNeedsApproval: () =>
    new DomainError(
      'MFA_DISABLE_REQUIRES_APPROVAL',
      403,
      'Désactiver la 2FA demande le niveau Validation',
    ),
  /** Décision n° 48 : le code de connexion part par e-mail */
  mfaEmailRequired: () =>
    new DomainError(
      'MFA_EMAIL_REQUIRED',
      422,
      'Une adresse e-mail est obligatoire quand la 2FA s’applique',
    ),
  roleLocked: () =>
    new DomainError('ROLE_LOCKED', 409, 'Les droits du Super Admin ne sont pas modifiables'),
  roleSystem: () => new DomainError('ROLE_SYSTEM', 409, 'Un rôle livré n’est jamais supprimé'),
  roleInUse: () => new DomainError('ROLE_IN_USE', 409, 'Rôle encore attribué à des comptes'),
  roleNameTaken: () => new DomainError('ROLE_NAME_TAKEN', 409, 'Nom de rôle déjà utilisé'),
  roleNotFound: () => new DomainError('ROLE_NOT_FOUND', 422, 'Rôle inconnu'),
  roleAudienceMismatch: () =>
    new DomainError('ROLE_AUDIENCE_MISMATCH', 422, 'Rôle prévu pour un autre public'),
  unknownFeature: (features: readonly string[]) =>
    new DomainError(
      'UNKNOWN_FEATURE',
      422,
      'Fonction absente du catalogue',
      features.map((feature): FieldProblem => ({
        path: `permissions.${feature}`,
        code: 'UNKNOWN_FEATURE',
        message: feature,
      })),
    ),
  scopeTypeNotSupported: () =>
    new DomainError('SCOPE_TYPE_NOT_SUPPORTED', 422, 'Type de périmètre pas encore disponible'),
  /** Décision n° 58 : un livreur a une seule agence */
  driverSingleBranch: () =>
    new DomainError(
      'DRIVER_SCOPE_SINGLE_BRANCH',
      422,
      'Un livreur est rattaché à une seule agence',
    ),
  /** Décision n° 59 : le périmètre doit être celui imposé par les rôles (le plus large) */
  scopeNotAllowedByRoles: (expected: string) =>
    new DomainError(
      'SCOPE_NOT_ALLOWED_BY_ROLES',
      422,
      'Périmètre différent de celui imposé par les rôles',
      [{ path: 'scopes', code: expected, message: expected }],
    ),
  branchNotFound: () => new DomainError('BRANCH_NOT_FOUND', 422, 'Agence inconnue ou archivée'),
  /** `errors[]` nomme le ou les identifiants pris, pour placer l'erreur sous le bon champ */
  identifierTaken: (fields: readonly IdentifierField[]) =>
    new DomainError(
      'USER_IDENTIFIER_TAKEN',
      409,
      'E-mail ou téléphone déjà utilisé',
      fields.map((path) => IDENTIFIER_TAKEN[path]),
    ),
  /** Décision n° 61 : les accès partent à l'adresse e-mail du compte */
  credentialsEmailMissing: () =>
    new DomainError('CREDENTIALS_EMAIL_MISSING', 422, 'Compte sans adresse e-mail'),
  /** Décision n° 61 : e-mail non parti, transaction annulée (le mot de passe ne change pas) */
  credentialsEmailFailed: () =>
    new DomainError('CREDENTIALS_EMAIL_FAILED', 503, 'L’e-mail des accès n’a pas pu être envoyé'),
  /** Il faut l'un ou l'autre : les deux champs sont signalés */
  identifierRequired: () =>
    new DomainError(
      'USER_IDENTIFIER_REQUIRED',
      422,
      'E-mail ou téléphone obligatoire',
      (['email', 'phone'] as const).map((path) => ({
        path,
        code: 'USER_IDENTIFIER_REQUIRED',
        message: 'E-mail ou téléphone obligatoire',
      })),
    ),
} as const;
