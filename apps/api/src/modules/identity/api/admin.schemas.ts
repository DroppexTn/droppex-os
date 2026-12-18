import { PageQueryShape, pageSchema } from '../../../core/http/pagination.js';
import { z } from 'zod';
import { PERMISSION_LEVELS } from '../../../core/auth/permission-level.js';
import { MANAGED_AUDIENCES } from '../domain/access-guards.js';
import { normalizePhone } from '../domain/identifiers.js';
import { PASSWORD_MAX_LENGTH } from '../domain/password-policy.js';
import { LocaleSchema } from './identity.schemas.js';

// Administration des accès (décision n° 50, DAT §8, §10). Entrées : z.strictObject (champ inconnu refusé).

export const IdParamSchema = z.uuid();

const version = z.number().int().positive().describe('version lue (409 si modifié entre-temps)');
export const VersionBodySchema = z.strictObject({ version });
export const VersionQuerySchema = z.strictObject({ version: z.coerce.number().int().positive() });

const AudienceSchema = z.enum(MANAGED_AUDIENCES);
const LevelSchema = z.enum(PERMISSION_LEVELS);
const ScopeTypeSchema = z.enum([
  'GLOBAL',
  'BRANCH',
  'ACCOUNT',
  'SUB_ACCOUNT',
  'WAREHOUSE',
  'OFFICE',
]);

export const EmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
/** Numéro tunisien à 8 chiffres, enregistré au format +216XXXXXXXX */
export const PhoneSchema = z
  .string()
  .trim()
  .max(20)
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: 'custom', message: 'Numéro tunisien à 8 chiffres attendu' });
      return z.NEVER;
    }
    return phone;
  });
export const DisplayNameSchema = z.string().trim().min(2).max(120);
const PasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);

/** Périmètre (DAT §10) : `scopeId` = agence pour BRANCH, absent pour GLOBAL. */
const ScopeInputSchema = z
  .strictObject({ scopeType: ScopeTypeSchema, scopeId: z.uuid().optional() })
  .refine((s) => (s.scopeType === 'GLOBAL') === !s.scopeId, {
    message: 'scopeId obligatoire sauf pour GLOBAL, où il est interdit',
    path: ['scopeId'],
  });
const ScopesInputSchema = z.array(ScopeInputSchema).max(50);
export type ScopeInput = z.infer<typeof ScopeInputSchema>;

/** Fonction (`module.fonction` du catalogue) → niveau ; HIDDEN retire le droit. */
const PermissionsInputSchema = z
  .record(z.string().max(80), LevelSchema)
  .refine((p) => Object.keys(p).length <= 200, { message: '200 fonctions au plus' });

// Catalogue

export const PermissionCatalogSchema = z.object({
  levels: z.array(LevelSchema),
  features: z.array(z.object({ key: z.string(), description: z.string() })),
});

/** Longueurs minimales des mots de passe (DAT §10, décision n° 60) */
export const PasswordPolicySchema = z.object({
  minLength: z.number().int(),
  weakMinLength: z.number().int(),
});

/** Avertissements d'un mot de passe accepté malgré sa faiblesse (décision n° 60) */
export const PasswordWarningsSchema = z.array(
  z.enum(['TOO_SHORT', 'TOO_COMMON', 'CONTAINS_IDENTIFIER']),
);

// Rôles

/**
 * Périmètre imposé aux comptes qui portent le rôle (décision n° 59) : Global, une ou plusieurs agences,
 * exactement une agence. Le plus large des rôles d'un compte s'applique.
 */
export const RoleScopeKindSchema = z.enum(['GLOBAL', 'MULTI_BRANCH', 'SINGLE_BRANCH']);

export const RoleSchema = z.object({
  id: z.uuid(),
  /** Code stable des rôles livrés ; absent pour un rôle personnalisé */
  code: z.string().nullable(),
  name: z.string(),
  audience: AudienceSchema,
  /** Rôle livré : jamais supprimé (décision n° 50) */
  isSystem: z.boolean(),
  /**
   * Rôle sensible : 2FA proposée par défaut à la création d'un compte (décision n° 55). Réglable à la
   * création et à la modification du rôle (décision n° 56) ; le Super Admin reste toujours sensible.
   */
  mfaRequired: z.boolean(),
  /** Périmètre imposé aux titulaires (décision n° 59) ; null pour les rôles marchands et Office */
  scopeKind: RoleScopeKindSchema.nullable(),
  /** Nombre de comptes qui portent ce rôle */
  holders: z.number().int(),
  /** Fonction → niveau ; une fonction absente est masquée (HIDDEN) */
  permissions: z.record(z.string(), LevelSchema),
  version: z.number().int(),
});
export type RoleDto = z.infer<typeof RoleSchema>;

export const CreateRoleBodySchema = z.strictObject({
  name: DisplayNameSchema,
  audience: AudienceSchema,
  /** Rôle sensible (décision n° 56) ; par défaut non */
  mfaRequired: z.boolean().default(false),
  /**
   * Périmètre imposé aux titulaires (décision n° 59) ; par défaut une seule agence. Un rôle livreur est
   * toujours à une seule agence (décision n° 58, `422 DRIVER_SCOPE_SINGLE_BRANCH`).
   */
  scopeKind: RoleScopeKindSchema.default('SINGLE_BRANCH'),
  permissions: PermissionsInputSchema.default({}),
});
export type CreateRoleBody = z.infer<typeof CreateRoleBodySchema>;

export const UpdateRoleBodySchema = z.strictObject({
  version,
  name: DisplayNameSchema.optional(),
  /**
   * Rôle sensible (décision n° 56) : change seulement la 2FA proposée aux prochains comptes, jamais
   * celle des comptes existants (décision n° 55). Refusé pour le Super Admin (`ROLE_LOCKED`).
   */
  mfaRequired: z.boolean().optional(),
  /**
   * Périmètre imposé aux titulaires (décision n° 59) : ne modifie aucun compte existant. Refusé pour le
   * Super Admin (`ROLE_LOCKED`, toujours Global) ; un rôle livreur reste à une seule agence.
   */
  scopeKind: RoleScopeKindSchema.optional(),
  /** Seulement les fonctions à changer */
  permissions: PermissionsInputSchema.optional(),
});
export type UpdateRoleBody = z.infer<typeof UpdateRoleBodySchema>;

// Comptes

export const UserListQuerySchema = z.strictObject({
  /** Nom, e-mail ou téléphone */
  q: z.string().trim().max(100).optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  audience: AudienceSchema.optional(),
  roleId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  /** Pagination numérotée (décision n° 96) */
  ...PageQueryShape,
});
export type UserListQuery = z.infer<typeof UserListQuerySchema>;

export const AdminUserSchema = z.object({
  id: z.uuid(),
  audience: AudienceSchema,
  displayName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  status: z.enum(['ACTIVE', 'DISABLED']),
  locale: LocaleSchema,
  /** 2FA du compte : code envoyé par e-mail à chaque connexion (décisions n° 48 et 55) */
  mfaEnabled: z.boolean(),
  /** Décision n° 60 : mots de passe faibles autorisés (6 caractères minimum, le reste en avertissement) */
  weakPasswordAllowed: z.boolean(),
  roles: z.array(z.object({ id: z.uuid(), code: z.string().nullable(), name: z.string() })),
  scopes: z.array(z.object({ scopeType: ScopeTypeSchema, scopeId: z.uuid().nullable() })),
  /** Droits effectifs : niveau le plus fort de tous ses rôles (DAT §10) */
  permissions: z.record(z.string(), LevelSchema),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  version: z.number().int(),
});
export type AdminUserDto = z.infer<typeof AdminUserSchema>;

/** Compte créé ou mot de passe réinitialisé : avertissements d'un mot de passe faible accepté (décision n° 60) */
export const AdminUserWithWarningsSchema = AdminUserSchema.extend({
  passwordWarnings: PasswordWarningsSchema,
});

/** Page de la liste des comptes (décision n° 96) */
export const UserPageSchema = pageSchema(AdminUserSchema);
export type UserPageDto = z.infer<typeof UserPageSchema>;

export const CreateUserBodySchema = z
  .strictObject({
    audience: AudienceSchema,
    displayName: DisplayNameSchema,
    email: EmailSchema.optional(),
    phone: PhoneSchema.optional(),
    /**
     * Décision n° 102 : mot de passe provisoire généré par le serveur (décision n° 100), envoyé à
     * l'adresse du compte (`EMAIL`, e-mail obligatoire) ou renvoyé une seule fois (`COPY`)
     */
    credentialsDelivery: z.enum(['EMAIL', 'COPY']),
    /**
     * Décision n° 60 : le compte autorise les mots de passe faibles (seule règle :
     * `identity.weak_password_min_length`, le reste en avertissement), aussi pour ses changements
     */
    weakPasswordAllowed: z.boolean().default(false),
    locale: LocaleSchema.default('fr'),
    roleIds: z.array(z.uuid()).min(1).max(20),
    scopes: ScopesInputSchema,
    /**
     * 2FA du compte (décision n° 55) ; absente : activée si un des rôles est sensible (`mfaRequired`).
     * Un changement de rôle ne la modifie pas ensuite.
     */
    mfaEnabled: z.boolean().optional(),
  })
  .refine((body) => body.email !== undefined || body.phone !== undefined, {
    message: 'E-mail ou téléphone obligatoire',
    path: ['email'],
  });
export type CreateUserBody = z.infer<typeof CreateUserBodySchema>;

/** Compte créé (décision n° 102) : mot de passe provisoire renvoyé seulement pour `COPY`, une seule fois */
export const CreatedUserSchema = AdminUserSchema.extend({ password: z.string().nullable() });
export type CreatedUserDto = z.infer<typeof CreatedUserSchema>;

export const UpdateUserBodySchema = z.strictObject({
  version,
  displayName: DisplayNameSchema.optional(),
  /** null retire l'e-mail */
  email: EmailSchema.nullable().optional(),
  /** null retire le téléphone */
  phone: PhoneSchema.nullable().optional(),
  locale: LocaleSchema.optional(),
});
export type UpdateUserBody = z.infer<typeof UpdateUserBodySchema>;

export const SetUserRolesBodySchema = z.strictObject({
  version,
  roleIds: z.array(z.uuid()).max(20),
  /**
   * Nouveau périmètre, enregistré avec les rôles dans la même transaction, quand les nouveaux rôles en
   * exigent un autre (décision n° 59) ; absent : le périmètre actuel est gardé et doit convenir.
   */
  scopes: ScopesInputSchema.optional(),
});
export type SetUserRolesBody = z.infer<typeof SetUserRolesBodySchema>;

export const SetUserScopesBodySchema = z.strictObject({ version, scopes: ScopesInputSchema });
export type SetUserScopesBody = z.infer<typeof SetUserScopesBodySchema>;

export const SetMfaBodySchema = z.strictObject({ version, mfaEnabled: z.boolean() });
export type SetMfaBody = z.infer<typeof SetMfaBodySchema>;

export const ResetPasswordBodySchema = z.strictObject({ version, password: PasswordSchema });

/** Décision n° 60 : mots de passe faibles autorisés sur le compte (`access:APPROVE`) */
export const SetWeakPasswordBodySchema = z.strictObject({
  version,
  weakPasswordAllowed: z.boolean(),
});
export type SetWeakPasswordBody = z.infer<typeof SetWeakPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof ResetPasswordBodySchema>;

/**
 * Décision n° 61 : nouveaux accès du compte (mot de passe provisoire généré par le serveur, sessions
 * coupées). `EMAIL` les envoie à l'adresse du compte ; `COPY` renvoie le mot de passe une seule fois,
 * pour le transmettre par une autre voie (WhatsApp…).
 */
export const IssueCredentialsBodySchema = z.strictObject({
  version,
  delivery: z.enum(['EMAIL', 'COPY']),
});
export type IssueCredentialsBody = z.infer<typeof IssueCredentialsBodySchema>;

export const IssuedCredentialsSchema = z.object({
  user: AdminUserSchema,
  /** Mot de passe provisoire : renvoyé seulement pour `COPY`, jamais relisible ensuite */
  password: z.string().nullable(),
});
export type IssuedCredentialsDto = z.infer<typeof IssuedCredentialsSchema>;
