import { z } from 'zod';
import { PageQueryShape, pageSchema } from '../../../core/http/pagination.js';
import { PARCEL_STATES } from '../domain/parcel-state-machine.js';
import { CARTONS_MAX, CARTONS_MIN, TN_PHONE } from '../domain/parcel-rules.js';

// Formats des routes des colis (règle d'or n° 8 ; DS-03 §4 et §5, DS-04 §4, DAT §8 ; décisions
// n° 110 à 114). Entrées : z.strictObject (champ inconnu = 400). Montants en millimes entiers TTC
// (règle d'or n° 2, décision n° 112), en nombres JSON (même choix que les comptes clients).

const uuid = z.uuid();
/** DS-03 §4.2 : mobile tunisien, 8 chiffres commençant par 2, 4, 5, 7 ou 9 */
const PhoneSchema = z.string().regex(TN_PHONE, 'Mobile tunisien : 8 chiffres en 2, 4, 5, 7 ou 9');
const MillimesSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const ParcelStateSchema = z.enum(PARCEL_STATES);
/** Tailles saisissables (décision n° 112) ; TG n'existe qu'à la rectification au quai */
export const MerchantSizeSchema = z.enum(['P', 'M', 'G']);
export const ParcelServiceSchema = z.enum(['DELIVERY', 'DELIVERY_EXCHANGE', 'PICKUP_RETURN']);
export const TimeSlotSchema = z.enum(['MORNING', 'AFTERNOON']);

/** Création d'un colis (DS-03 §4.2 ; champs Pro : décision n° 114) → EXCR */
export const ParcelBodySchema = z.strictObject({
  recipientName: z.string().trim().min(2).max(120),
  phone1: PhoneSchema,
  phone2: PhoneSchema.nullable().optional(),
  governorateId: uuid,
  delegationId: uuid,
  addressNote: z.string().trim().min(3).max(500),
  codMillimes: MillimesSchema,
  size: MerchantSizeSchema,
  service: ParcelServiceSchema,
  /** Nature de l'article à récupérer, obligatoire en Livraison + échange (DS-04 §4.1.5) */
  exchangeDescription: z.string().trim().min(2).max(300).nullable().optional(),
  cartonsCount: z.number().int().min(CARTONS_MIN).max(CARTONS_MAX).default(1),
  goodsTypeId: uuid,
  remark: z.string().trim().max(500).nullable().optional(),
  /** DS-03 §4.2 : assurance Premium (+10 DT TTC), confirmée par la fenêtre de l'écran */
  insurance: z.boolean().default(false),
  // Champs Pro (DS-04 §4.1, décision n° 114), refusés sur un compte Lite
  subAccountId: uuid.nullable().optional(),
  orderId: z.string().trim().min(1).max(80).nullable().optional(),
  openingAllowed: z.boolean().nullable().optional(),
  fragile: z.boolean().default(false),
  timeSlot: TimeSlotSchema.nullable().optional(),
});
export type ParcelBody = z.infer<typeof ParcelBodySchema>;

/** Modification d'un brouillon EXCR (DS-03 §5.1) : mêmes champs, partiels, avec la version lue */
export const UpdateParcelBodySchema = ParcelBodySchema.partial().extend({
  version: z.number().int().positive(),
});
export type UpdateParcelBody = z.infer<typeof UpdateParcelBodySchema>;

export const VersionQuerySchema = z.strictObject({
  version: z.coerce.number().int().positive(),
});
export type VersionQuery = z.infer<typeof VersionQuerySchema>;

/** Liste des colis du compte (DS-03 §5) : filtres dans l'adresse, pages numérotées (décision n° 96) */
export const ParcelListQuerySchema = z.strictObject({
  /** `EXCR` pour l'onglet « Colis créés », `ACTIVE` pour les colis dans le réseau */
  tab: z.enum(['EXCR', 'ACTIVE']).optional(),
  state: ParcelStateSchema.optional(),
  /** Référence S…, nom ou téléphone du destinataire */
  q: z.string().trim().min(1).max(80).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  governorateId: uuid.optional(),
  subAccountId: uuid.optional(),
  /** Bordereau déjà imprimé ou non (décision n° 119) */
  printed: z.enum(['true', 'false']).optional(),
  ...PageQueryShape,
});
export type ParcelListQuery = z.infer<typeof ParcelListQuerySchema>;

export const ParcelRefParamSchema = z
  .string()
  .regex(/^S\d{10}$/, 'Référence S + 10 chiffres attendue');

/** Analyse d'un texte collé (DS-03 §4.1) ; ne crée rien */
export const SmartPasteBodySchema = z.strictObject({
  text: z.string().trim().min(3).max(2000),
});
export type SmartPasteBody = z.infer<typeof SmartPasteBodySchema>;

export const RecipientPhoneParamSchema = z.string().regex(TN_PHONE);

// Réponses

export const CartonSchema = z.object({
  index: z.number().int(),
  total: z.number().int(),
  ref: z.string(),
});

export const ExchangeSchema = z.object({
  ref: z.string(),
  description: z.string(),
  /** DS-03 §5.2 (décision n° 113) ; seul PENDING est posé au lot 1 */
  status: z.enum(['PENDING', 'COLLECTED', 'AT_DEPOT', 'RETURN_TRANSIT', 'RECEIVED']),
});

/** Fiche d'un colis (DS-03 §5.2) */
export const ParcelSchema = z.object({
  id: uuid,
  ref: z.string(),
  state: ParcelStateSchema,
  stateAt: z.iso.datetime(),
  recipientName: z.string(),
  phone1: z.string(),
  phone2: z.string().nullable(),
  governorateId: uuid,
  delegationId: uuid,
  addressNote: z.string(),
  codMillimes: z.number().int(),
  deliveryFeeMillimes: z.number().int(),
  insurance: z.boolean(),
  insuranceFeeMillimes: z.number().int().nullable(),
  size: z.enum(['P', 'M', 'G', 'TG']),
  service: ParcelServiceSchema,
  cartonsCount: z.number().int(),
  goodsTypeId: uuid,
  remark: z.string().nullable(),
  subAccountId: uuid.nullable(),
  orderId: z.string().nullable(),
  openingAllowed: z.boolean().nullable(),
  fragile: z.boolean(),
  timeSlot: TimeSlotSchema.nullable(),
  cartons: z.array(CartonSchema),
  exchange: ExchangeSchema.nullable(),
  /** Dernière impression réussie du bordereau et nombre d'impressions (décision n° 119) */
  labelPrintedAt: z.iso.datetime().nullable(),
  labelPrintCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  version: z.number().int(),
});
export type ParcelDto = z.infer<typeof ParcelSchema>;

/** Ligne de la liste (DS-03 §5.1) : l'essentiel du tableau, la fiche porte le reste */
export const ParcelListItemSchema = ParcelSchema.omit({ cartons: true, exchange: true });
export type ParcelListItemDto = z.infer<typeof ParcelListItemSchema>;

export const ParcelPageSchema = pageSchema(ParcelListItemSchema);

/** Frise chronologique (DS-03 §5.2) : chaque étape franchie, avec date et heure */
export const TimelineEntrySchema = z.object({
  fromState: ParcelStateSchema.nullable(),
  toState: ParcelStateSchema,
  eventType: z.enum(['CREATED', 'UPDATED', 'DELETED']),
  reason: z.string().nullable(),
  occurredAt: z.iso.datetime(),
});
export const TimelineSchema = z.array(TimelineEntrySchema);
export type TimelineEntryDto = z.infer<typeof TimelineEntrySchema>;

/** Résultat du Smart Paste (DS-03 §4.1) : des propositions, rien n'est créé */
export const SmartPasteResultSchema = z.object({
  phone1: z.string().nullable(),
  phone2: z.string().nullable(),
  recipientName: z.string().nullable(),
  governorateId: uuid.nullable(),
  delegationId: uuid.nullable(),
  addressNote: z.string().nullable(),
});

/** Auto-complétion par téléphone (DS-03 §4.2), colis du compte seulement ; pas de Trust Score (AV-11) */
export const RecipientSchema = z.object({
  recipientName: z.string(),
  phone2: z.string().nullable(),
  governorateId: uuid,
  delegationId: uuid,
  addressNote: z.string(),
});

/** Ce que le formulaire de création doit savoir (coûts du compte, listes), en une lecture */
export const ParcelFormDataSchema = z.object({
  offer: z.enum(['LITE', 'PRO']),
  deliveryCostMillimes: z.number().int(),
  mediumSupplementMillimes: z.number().int(),
  largeSupplementMillimes: z.number().int(),
  insuranceFeeMillimes: z.number().int(),
  goodsTypes: z.array(
    z.object({
      id: uuid,
      code: z.string(),
      nameFr: z.string(),
      nameEn: z.string(),
      nameAr: z.string(),
    }),
  ),
  /** Boutiques où le membre peut créer (affectation comprise, DS-04 §3.1 ligne 9) ; vide en Lite */
  subAccounts: z.array(z.object({ id: uuid, businessName: z.string() })),
});
export type ParcelFormDataDto = z.infer<typeof ParcelFormDataSchema>;
