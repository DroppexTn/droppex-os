import { z } from 'zod';
import { LOCALES } from '../../../core/i18n/locale.js';
import { PERMISSION_LEVELS } from '../../../core/auth/permission-level.js';
import { PASSWORD_MAX_LENGTH } from '../domain/password-policy.js';
import { PIN_PATTERN, SCREEN_LOCK_IDLE_MINUTES } from '../domain/pin-policy.js';

// Formats des routes de connexion et de profil (règle d'or n° 8). Entrées : z.strictObject.

export const LoginBodySchema = z.strictObject({
  /** E-mail ou téléphone (DAT §10) */
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export type LoginBody = z.infer<typeof LoginBodySchema>;

/** Changement de son mot de passe (DAT §10) */
export const ChangePasswordBodySchema = z.strictObject({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

/** Mot de passe changé ; avertissements s'il est faible mais permis (décision n° 60) */
export const ChangePasswordResponseSchema = z.object({
  passwordWarnings: z.array(z.enum(['TOO_SHORT', 'TOO_COMMON', 'CONTAINS_IDENTIFIER'])),
});

/** Nouveau code pour le même défi (décision n° 48) */
export const MfaResendBodySchema = z.strictObject({ challengeToken: z.string().min(1).max(2_000) });
export const MfaVerifyBodySchema = z.strictObject({
  challengeToken: z.string().min(1).max(2_000),
  code: z.string().regex(/^\d{6}$/, '6 chiffres'),
});

/** Application mobile : le jeton de renouvellement voyage dans le corps (coffre sécurisé, DAT §10). */
export const RefreshBodySchema = z
  .strictObject({ refreshToken: z.string().min(1).max(200).optional() })
  .default({});

export const TokensSchema = z.object({
  status: z.literal('AUTHENTICATED'),
  accessToken: z.string(),
  expiresIn: z.number().int().describe('secondes'),
  /** Présent seulement pour l'application mobile ; sur le web, cookie HttpOnly */
  refreshToken: z.string().optional(),
});

/** Canal du code de vérification : e-mail aujourd'hui, SMS plus tard (décision n° 48) */
const MfaChannelSchema = z.enum(['email', 'sms']);

export const LoginResponseSchema = z.union([
  TokensSchema,
  z.object({
    /** Code de vérification envoyé : le saisir avec `POST /auth/mfa/verify` (décision n° 48) */
    status: z.literal('MFA_REQUIRED'),
    channel: MfaChannelSchema,
    /** Destination masquée (`a***n@droppex.com`) */
    destination: z.string(),
    challengeToken: z.string(),
    expiresIn: z.number().int(),
  }),
]);

export const MfaResendResponseSchema = z.object({
  channel: MfaChannelSchema,
  destination: z.string(),
});

/** Langue de l'interface (décision n° 45) */
export const LocaleSchema = z.enum(LOCALES);

export const UpdateLocaleBodySchema = z.strictObject({ locale: LocaleSchema });
export type UpdateLocaleBody = z.infer<typeof UpdateLocaleBodySchema>;

/** PIN personnel : 4 chiffres (décision n° 101, AV-06) */
export const PinSchema = z.string().regex(PIN_PATTERN, '4 chiffres');

/** Délai de verrouillage automatique en minutes, ou null = jamais (décision n° 101) */
export const ScreenLockIdleMinutesSchema = z.literal(SCREEN_LOCK_IDLE_MINUTES).nullable();

/** Activer le verrouillage ou changer le PIN : mot de passe actuel exigé (décision n° 101) */
export const SetScreenLockPinBodySchema = z.strictObject({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  pin: PinSchema,
});
export const UpdateScreenLockBodySchema = z.strictObject({
  idleMinutes: ScreenLockIdleMinutesSchema,
});
export const DisableScreenLockBodySchema = z.strictObject({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});
export const UnlockScreenBodySchema = z.strictObject({ pin: PinSchema });

/** Réglage et état du verrouillage de l'écran pour cette session (décision n° 101) */
export const ScreenLockStateSchema = z.object({
  enabled: z.boolean(),
  idleMinutes: ScreenLockIdleMinutesSchema,
  /** Cette session est verrouillée : afficher l'écran de verrouillage, même après un rechargement */
  locked: z.boolean(),
});

/** Compte client d'un marchand : raison sociale et offre (DS-03 Dropship Lite, DS-04 Pro Sender) */
export const MeClientAccountSchema = z.object({
  id: z.uuid(),
  businessName: z.string(),
  offer: z.enum(['LITE', 'PRO']),
});

export const MeSchema = z.object({
  id: z.uuid(),
  /** Compte client du marchand (propriétaire ou équipe) ; `null` pour le personnel, les livreurs et les Offices */
  account: MeClientAccountSchema.nullable(),
  audience: z.enum(['STAFF', 'DRIVER', 'MERCHANT', 'OFFICE']),
  displayName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** 2FA du compte : code envoyé par e-mail à chaque connexion (décisions n° 48 et 55) */
  mfaRequired: z.boolean(),
  /**
   * Règle de ses mots de passe (décision n° 60) : longueur minimale effective, longueur conseillée,
   * mots de passe faibles autorisés (avertissement sans blocage)
   */
  passwordPolicy: z.object({
    minLength: z.number().int(),
    recommendedLength: z.number().int(),
    weakAllowed: z.boolean(),
  }),
  /** Langue choisie ; chaque application ne propose que les siennes (portail : fr, en, ar ; autres : fr, en) */
  locale: LocaleSchema,
  screenLock: ScreenLockStateSchema,
  roles: z.array(z.object({ code: z.string().nullable(), name: z.string() })),
  /** Fonction → niveau ; une fonction absente est masquée (HIDDEN) */
  permissions: z.record(z.string(), z.enum(PERMISSION_LEVELS)),
  scope: z.object({
    global: z.boolean(),
    branchIds: z.array(z.uuid()),
    accountIds: z.array(z.uuid()),
    subAccountIds: z.array(z.uuid()),
    warehouseIds: z.array(z.uuid()),
    officeIds: z.array(z.uuid()),
  }),
});
export type MeDto = z.infer<typeof MeSchema>;
