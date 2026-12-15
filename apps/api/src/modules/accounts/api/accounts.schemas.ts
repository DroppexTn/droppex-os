import { z } from 'zod';
import { PageQueryShape, pageSchema } from '../../../core/http/pagination.js';
import { normalizeEmail, normalizePhone } from '../../identity/public/identity.facade.js';
import {
  ACCOUNT_OFFERS,
  ACCOUNT_STATUSES,
  BILLING_MODES,
  CIN_PATTERN,
  CLIENT_TYPES,
  DOCUMENT_KINDS,
  FISCAL_TYPES,
  PAYOUT_METHODS,
  PREPAID_BALANCE_MAX,
  RIB_PATTERN,
  SOCIAL_NETWORKS,
} from '../domain/account-rules.js';

// Formats des routes des comptes clients (règle d'or n° 8 ; DS-07 §6.1, décisions n° 70 à 87).
// Entrées : z.strictObject (champ inconnu = 400). Montants en millimes entiers (règle d'or n° 2).

const uuid = z.uuid();
const name = z.string().trim().min(2).max(120);
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional();

const PhoneSchema = z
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
const EmailSchema = z.email().max(254).transform(normalizeEmail);
const MillimesSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const CinSchema = z.string().trim().regex(CIN_PATTERN, '8 chiffres');
const BirthDateSchema = z.iso.date();
/** RIB : 20 chiffres ; la clé est vérifiée par le domaine (décision n° 91) */
const RibSchema = z.string().trim().regex(RIB_PATTERN, '20 chiffres');

/** Lien de réseau social (décision n° 83) ; réseau choisi dans une liste (décision n° 92) */
export const SocialLinkSchema = z.strictObject({
  network: z.enum(SOCIAL_NETWORKS),
  url: z.url({ protocol: /^https?$/ }).max(500),
});

/** Adresse de ramassage (décision n° 87) */
export const PickupAddressBodySchema = z.strictObject({
  label: optionalText(80),
  address: z.string().trim().min(3).max(300),
  delegationId: uuid,
});
export type PickupAddressBody = z.infer<typeof PickupAddressBodySchema>;

/** Image d'une pièce légale déjà envoyée par `POST /accounts/files` (décision n° 88) */
export const DocumentRefSchema = z.strictObject({
  kind: z.enum(DOCUMENT_KINDS),
  fileId: uuid,
});

const DocumentRefsSchema = z
  .array(DocumentRefSchema)
  .min(1)
  .max(40)
  .refine((refs) => new Set(refs.map((r) => r.fileId)).size === refs.length, {
    message: 'Même fichier cité deux fois',
  });

export const CredentialsDeliverySchema = z.enum(['EMAIL', 'COPY']);

/** Champs modifiables d'un compte (décision n° 78 : obligatoires sans `.optional()` à la création) */
const accountFields = {
  branchId: uuid,
  governorateId: uuid,
  delegationId: uuid,
  ownerName: name,
  businessName: name,
  legalName: optionalText(160),
  address: z.string().trim().min(3).max(300),
  postalCode: optionalText(10),
  phone1: PhoneSchema,
  phone2: PhoneSchema.nullable().optional(),
  /** Facultatif (décision n° 98) : sans e-mail, connexion par le téléphone 1, accès par copie */
  email: EmailSchema.nullable().optional(),
  fiscalType: z.enum(FISCAL_TYPES),
  patente: optionalText(40),
  rne: optionalText(40),
  cin: CinSchema.nullable().optional(),
  birthDate: BirthDateSchema.nullable().optional(),
  clientType: z.enum(CLIENT_TYPES),
  productNature: optionalText(500),
  billingMode: z.enum(BILLING_MODES),
  /** Nombre de livraisons du Pack Prépayé : obligatoire en `PREPAID`, ignoré sinon (n° 97) */
  prepaidBalance: z.number().int().min(1).max(PREPAID_BALANCE_MAX).nullable().optional(),
  /** Coût de livraison de base, celui d'un colis Petit (décision n° 81) */
  deliveryCostMillimes: MillimesSchema,
  returnCostMillimes: MillimesSchema,
  /** Suppléments de taille Moyen et Grand, ajoutés au coût de base (décision n° 99) */
  mediumSupplementMillimes: MillimesSchema,
  largeSupplementMillimes: MillimesSchema,
  payoutMethod: z.enum(PAYOUT_METHODS),
  /** Obligatoire en virement, vidé en espèces (décision n° 91) */
  rib: RibSchema.nullable().optional(),
  socialLinks: z.array(SocialLinkSchema).max(20),
  note: optionalText(2000),
};

export const CreateAccountBodySchema = z.strictObject({
  ...accountFields,
  /** Lite par défaut (décision n° 72) */
  offer: z.enum(ACCOUNT_OFFERS).default('LITE'),
  socialLinks: accountFields.socialLinks.default([]),
  pickupAddress: PickupAddressBodySchema,
  /**
   * Commercial responsable (décision n° 93) : obligatoire avec `accounts` Validation ; pour un
   * commercial, toujours lui-même (à omettre)
   */
  salesRepId: uuid.optional(),
  /** Pièces jointes : pièce légale du type fiscal (n° 88), RIB en virement (n° 91) */
  documents: DocumentRefsSchema,
  /** Langue de l'e-mail des accès et du portail (décision n° 45) */
  locale: z.enum(['fr', 'en', 'ar']).default('fr'),
  credentialsDelivery: CredentialsDeliverySchema,
});
export type CreateAccountBody = z.infer<typeof CreateAccountBodySchema>;

/** Modification partielle ; l'offre ne change pas ici (passage en Pro : AV-34) */
export const UpdateAccountBodySchema = z.strictObject(accountFields).partial().extend({
  /** Changer le commercial responsable demande `accounts` Validation (décision n° 93) */
  salesRepId: uuid.optional(),
  version: z.number().int().positive(),
});
export type UpdateAccountBody = z.infer<typeof UpdateAccountBodySchema>;

export const SetPickupAddressBodySchema = PickupAddressBodySchema.extend({
  version: z.number().int().positive(),
});
export type SetPickupAddressBody = z.infer<typeof SetPickupAddressBodySchema>;

export const AddAccountDocumentsBodySchema = z.strictObject({
  version: z.number().int().positive(),
  documents: DocumentRefsSchema,
});
export type AddAccountDocumentsBody = z.infer<typeof AddAccountDocumentsBodySchema>;

export const IssueAccountCredentialsBodySchema = z.strictObject({
  delivery: CredentialsDeliverySchema,
});
export type IssueAccountCredentialsBody = z.infer<typeof IssueAccountCredentialsBodySchema>;

export const VersionBodySchema = z.strictObject({ version: z.number().int().positive() });
export type VersionBody = z.infer<typeof VersionBodySchema>;

/** Changement d'offre depuis la fiche (décision n° 94) */
export const ChangeAccountOfferBodySchema = z.strictObject({
  offer: z.enum(ACCOUNT_OFFERS),
  version: z.number().int().positive(),
});
export type ChangeAccountOfferBody = z.infer<typeof ChangeAccountOfferBodySchema>;

export const VersionQuerySchema = z.strictObject({ version: z.coerce.number().int().positive() });
export type VersionQuery = z.infer<typeof VersionQuerySchema>;

export const IdParamSchema = uuid;

export const AccountListQuerySchema = z.strictObject({
  /** Nom commercial, propriétaire, téléphone, e-mail, CIN ou nom du commercial responsable (n° 93) */
  q: z.string().trim().max(100).optional(),
  branchId: uuid.optional(),
  offer: z.enum(ACCOUNT_OFFERS).optional(),
  status: z.enum(ACCOUNT_STATUSES).optional(),
  /** Commercial responsable, ou `none` pour les comptes sans responsable (décision n° 93) */
  salesRepId: z.union([uuid, z.literal('none')]).optional(),
  /** Pagination numérotée (décision n° 96) */
  ...PageQueryShape,
});
export type AccountListQuery = z.infer<typeof AccountListQuerySchema>;

// Réponses

/** Fichier envoyé, à citer dans `documents` (décision n° 89) */
export const UploadedFileSchema = z.object({
  fileId: uuid,
  mime: z.string(),
  size: z.number().int(),
});
export type UploadedFileDto = z.infer<typeof UploadedFileSchema>;

/** Image d'une pièce légale ; le contenu se lit par `GET …/documents/{documentId}/content` */
export const AccountDocumentSchema = z.object({
  id: uuid,
  kind: z.enum(DOCUMENT_KINDS),
  mime: z.string(),
  size: z.number().int(),
  createdAt: z.iso.datetime(),
});

export const PickupAddressSchema = z.object({
  id: uuid,
  label: z.string().nullable(),
  address: z.string(),
  delegationId: uuid,
  /** Gouvernorat de la délégation, pour la retrouver dans la liste ; null si elle a disparu */
  governorateId: uuid.nullable(),
  version: z.number().int(),
});

/** Fiche du compte ; le RIB est lu avec `accounts` Lecture (décision n° 91). */
export const AccountSchema = z.object({
  id: uuid,
  offer: z.enum(ACCOUNT_OFFERS),
  status: z.enum(ACCOUNT_STATUSES),
  branchId: uuid,
  governorateId: uuid,
  delegationId: uuid,
  /** Commercial responsable (décision n° 93) ; nom vide si le compte de ce commercial est supprimé */
  salesRep: z.object({ id: uuid, name: z.string().nullable() }).nullable(),
  ownerName: z.string(),
  businessName: z.string(),
  legalName: z.string().nullable(),
  address: z.string(),
  postalCode: z.string().nullable(),
  phone1: z.string(),
  phone2: z.string().nullable(),
  email: z.string().nullable(),
  fiscalType: z.enum(FISCAL_TYPES),
  patente: z.string().nullable(),
  rne: z.string().nullable(),
  cin: z.string().nullable(),
  birthDate: z.iso.date().nullable(),
  clientType: z.enum(CLIENT_TYPES),
  productNature: z.string().nullable(),
  billingMode: z.enum(BILLING_MODES),
  prepaidBalance: z.number().int().nullable(),
  deliveryCostMillimes: z.number().int(),
  returnCostMillimes: z.number().int(),
  mediumSupplementMillimes: z.number().int(),
  largeSupplementMillimes: z.number().int(),
  payoutMethod: z.enum(PAYOUT_METHODS),
  rib: z.string().nullable(),
  socialLinks: z.array(z.object({ network: z.enum(SOCIAL_NETWORKS), url: z.string() })),
  note: z.string().nullable(),
  pickupAddresses: z.array(PickupAddressSchema),
  documents: z.array(AccountDocumentSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  version: z.number().int(),
});
export type AccountDto = z.infer<typeof AccountSchema>;

export const AccountSummarySchema = AccountSchema.pick({
  id: true,
  offer: true,
  status: true,
  branchId: true,
  salesRep: true,
  ownerName: true,
  businessName: true,
  phone1: true,
  email: true,
  createdAt: true,
  version: true,
});
export type AccountSummaryDto = z.infer<typeof AccountSummarySchema>;

/** Page de la liste (décision n° 96) */
export const AccountPageSchema = pageSchema(AccountSummarySchema);
export type AccountPageDto = z.infer<typeof AccountPageSchema>;

/** Création ou nouveaux accès : `password` seulement en `COPY`, une seule fois (décision n° 70) */
export const AccountWithCredentialsSchema = z.object({
  account: AccountSchema,
  password: z.string().nullable(),
});
export type AccountWithCredentialsDto = z.infer<typeof AccountWithCredentialsSchema>;

/** Nouveaux accès : `password` seulement en `COPY`, une seule fois (décision n° 70) */
export const IssuedAccountCredentialsSchema = z.object({ password: z.string().nullable() });

/**
 * Valeurs proposées à la création d'un compte (décisions n° 92 et 99 ; paramètres, règle d'or n° 7)
 */
export const AccountDefaultsSchema = z.object({
  /** Code de l'agence choisie d'office, si elle est dans le périmètre de l'utilisateur */
  branchCode: z.string().nullable(),
  deliveryCostMillimes: z.number().int(),
  returnCostMillimes: z.number().int(),
  mediumSupplementMillimes: z.number().int(),
  largeSupplementMillimes: z.number().int(),
});
export type AccountDefaultsDto = z.infer<typeof AccountDefaultsSchema>;

/** Commercial responsable possible (décision n° 93) : nom et agences couvertes */
export const SalesRepSchema = z.object({
  id: uuid,
  name: z.string(),
  global: z.boolean(),
  branchIds: z.array(uuid),
});
export const SalesRepListSchema = z.array(SalesRepSchema);
export type SalesRepDto = z.infer<typeof SalesRepSchema>;
