import { z } from 'zod';
import { BRANCH_KINDS, CIRCUIT_ZONES, READABLE_CODE, WEEKDAYS } from '../domain/geo.js';

// Formats des routes du référentiel géographique (règle d'or n° 8). Entrées : z.strictObject.

const uuid = z.uuid();
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const weekday = z
  .number()
  .int()
  .refine((d) => (WEEKDAYS as readonly number[]).includes(d), 'jour ISO 1 à 7');
/** Code de circuit court en majuscules (ex. SOU-01) */
const code = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^[A-Z0-9-]+$/, 'majuscules, chiffres et tirets');
/** Code de gouvernorat ou d'agence : nom complet en MAJUSCULES et tiret bas (BOUZID, décision n° 44) */
export const ReadableCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(READABLE_CODE, 'nom complet en MAJUSCULES et tiret bas (ex. BOUZID)');
const name = z.string().trim().min(2).max(120);

export const GovernorateSchema = z.object({
  id: uuid,
  /** Nom complet en MAJUSCULES et tiret bas (BEN_AROUS) ; inchangé au renommage (décision n° 64) */
  code: z.string(),
  name: z.string(),
  delegationCount: z.number().int().describe('délégations non archivées'),
  version: z.number().int(),
});
export type GovernorateDto = z.infer<typeof GovernorateSchema>;

/** Renommage d'un gouvernorat (décision n° 64) : le code ne change pas */
export const UpdateGovernorateBodySchema = z.strictObject({
  version: z.number().int().positive(),
  name,
});
export type UpdateGovernorateBody = z.infer<typeof UpdateGovernorateBodySchema>;

/** Délégation (décision n° 65) : sans délai propre, rattachée à une agence par son seul circuit */
export const DelegationSchema = z.object({
  id: uuid,
  governorateId: uuid,
  name: z.string(),
  centerLat: z.number().nullable(),
  centerLng: z.number().nullable(),
  defaultCircuitId: uuid.nullable().describe('circuit principal (DS-08 §5.1)'),
  branchId: uuid
    .nullable()
    .describe('agence du circuit principal, en lecture seule ; null sans circuit (décision n° 65)'),
  version: z.number().int(),
});
export type DelegationDto = z.infer<typeof DelegationSchema>;

export const DelegationSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(2).max(60),
  governorateCode: ReadableCodeSchema.optional(),
});

/** Nom et centre (décisions n° 64 et 65) ; le circuit se choisit depuis le circuit */
export const UpdateDelegationBodySchema = z.strictObject({
  version: z.number().int().positive(),
  name: name.optional(),
  centerLat: latitude.nullable().optional(),
  centerLng: longitude.nullable().optional(),
});
export type UpdateDelegationBody = z.infer<typeof UpdateDelegationBodySchema>;

export const BranchSchema = z.object({
  id: uuid,
  code: z.string(),
  name: z.string(),
  kind: z.enum(BRANCH_KINDS),
  address: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  version: z.number().int(),
  archivedAt: z.iso.datetime().nullable(),
});
export type BranchDto = z.infer<typeof BranchSchema>;

export const CreateBranchBodySchema = z.strictObject({
  code: ReadableCodeSchema,
  name,
  kind: z.enum(BRANCH_KINDS),
  address: z.string().trim().max(250).optional(),
  lat: latitude.optional(),
  lng: longitude.optional(),
});
export type CreateBranchBody = z.infer<typeof CreateBranchBodySchema>;

export const UpdateBranchBodySchema = z.strictObject({
  version: z.number().int().positive(),
  name: name.optional(),
  kind: z.enum(BRANCH_KINDS).optional(),
  address: z.string().trim().max(250).nullable().optional(),
  lat: latitude.nullable().optional(),
  lng: longitude.nullable().optional(),
});
export type UpdateBranchBody = z.infer<typeof UpdateBranchBodySchema>;

export const CircuitSchema = z.object({
  id: uuid,
  branchId: uuid,
  code: z.string(),
  name: z.string(),
  zone: z.enum(CIRCUIT_ZONES),
  openDays: z.array(z.number().int()),
  delegationCount: z.number().int().describe('délégations rattachées (DS-08 §5.1)'),
  version: z.number().int(),
});
export type CircuitDto = z.infer<typeof CircuitSchema>;

export const CircuitListQuerySchema = z.strictObject({
  branchId: uuid.optional(),
});

export const CreateCircuitBodySchema = z.strictObject({
  branchId: uuid,
  code,
  name,
  zone: z.enum(CIRCUIT_ZONES),
  openDays: z.array(weekday).max(7).default([]),
});
export type CreateCircuitBody = z.infer<typeof CreateCircuitBodySchema>;

export const UpdateCircuitBodySchema = z.strictObject({
  version: z.number().int().positive(),
  code: code.optional(),
  name: name.optional(),
  zone: z.enum(CIRCUIT_ZONES).optional(),
});
export type UpdateCircuitBody = z.infer<typeof UpdateCircuitBodySchema>;

export const SetOpenDaysBodySchema = z.strictObject({
  version: z.number().int().positive(),
  weekdays: z.array(weekday).max(7),
});
export type SetOpenDaysBody = z.infer<typeof SetOpenDaysBodySchema>;

/** Délégation d'un circuit (fiche du circuit) */
export const CircuitDelegationSchema = z.object({
  id: uuid,
  name: z.string(),
  governorateCode: z.string(),
  governorateName: z.string(),
  version: z.number().int(),
});
export type CircuitDelegationDto = z.infer<typeof CircuitDelegationSchema>;

/** Délégations du circuit, liste complète (décision n° 65) : celles absentes sont détachées */
export const SetCircuitDelegationsBodySchema = z.strictObject({
  version: z.number().int().positive(),
  delegationIds: z
    .array(uuid)
    .max(400)
    .refine((ids) => new Set(ids).size === ids.length, 'sans doublon'),
});
export type SetCircuitDelegationsBody = z.infer<typeof SetCircuitDelegationsBodySchema>;

/** Circuit d'une délégation, choisi depuis la délégation (décision n° 66) ; null : sans circuit */
export const SetDelegationCircuitBodySchema = z.strictObject({
  version: z.number().int().positive(),
  circuitId: uuid.nullable(),
});
export type SetDelegationCircuitBody = z.infer<typeof SetDelegationCircuitBodySchema>;

export const VersionBodySchema = z.strictObject({ version: z.number().int().positive() });
/** `?version=` d'une suppression (décision n° 68) */
export const VersionQuerySchema = z.strictObject({ version: z.coerce.number().int().positive() });
export type VersionQuery = z.infer<typeof VersionQuerySchema>;

export const IdParamSchema = uuid;
