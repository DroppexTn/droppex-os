import { z } from 'zod';
import { DELIVERY_DELAY_KINDS } from '../domain/delivery-delay.js';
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
  zoneCount: z.number().int().describe('zones de livraison non archivées'),
  version: z.number().int(),
});
export type GovernorateDto = z.infer<typeof GovernorateSchema>;

/** Renommage d'un gouvernorat (décision n° 64) : le code ne change pas */
export const UpdateGovernorateBodySchema = z.strictObject({
  version: z.number().int().positive(),
  name,
});
export type UpdateGovernorateBody = z.infer<typeof UpdateGovernorateBodySchema>;

export const DelegationSchema = z.object({
  id: uuid,
  governorateId: uuid,
  name: z.string(),
  centerLat: z.number().nullable(),
  centerLng: z.number().nullable(),
  branchId: uuid.nullable(),
  defaultCircuitId: uuid.nullable(),
  /** Délai de livraison (liste officielle Droppex, décision n° 42) */
  delivery: z.object({
    kind: z.enum(DELIVERY_DELAY_KINDS),
    minHours: z.number().int().nullable(),
    maxHours: z.number().int().nullable(),
    perWeek: z
      .number()
      .nullable()
      .describe('passages par semaine (0,5 = une fois toutes les deux semaines)'),
    label: z
      .string()
      .nullable()
      .describe(
        'libellé exact de la liste officielle ; null après une modification (décision n° 64)',
      ),
  }),
  version: z.number().int(),
});
export type DelegationDto = z.infer<typeof DelegationSchema>;

export const DelegationSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(2).max(60),
  governorateCode: ReadableCodeSchema.optional(),
});

const hours = z.number().int().min(1).max(720);
/** Délai saisi (décision n° 64) : le type et ses seules valeurs utiles */
export const DelayInputSchema = z.discriminatedUnion('kind', [
  z
    .strictObject({
      kind: z.literal('HOURS'),
      minHours: hours,
      maxHours: hours.nullable().optional(),
    })
    .refine((d) => d.maxHours == null || d.maxHours >= d.minHours, {
      path: ['maxHours'],
      message: 'au moins égal au minimum',
    }),
  z.strictObject({
    kind: z.literal('WEEKLY'),
    perWeek: z
      .number()
      .min(0.1)
      .max(7)
      .describe('passages par semaine (0,5 = toutes les deux semaines)'),
  }),
  z.strictObject({ kind: z.literal('OUT_OF_ZONE') }),
  z.strictObject({ kind: z.literal('UNDEFINED') }),
]);

export const UpdateDelegationBodySchema = z.strictObject({
  version: z.number().int().positive(),
  name: name.optional(),
  delivery: DelayInputSchema.optional(),
  branchId: uuid.nullable().optional(),
  defaultCircuitId: uuid.nullable().optional(),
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
  version: z.number().int(),
  archivedAt: z.iso.datetime().nullable(),
});
export type CircuitDto = z.infer<typeof CircuitSchema>;

export const CircuitListQuerySchema = z.strictObject({
  branchId: uuid.optional(),
  includeArchived: z.enum(['true', 'false']).optional(),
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

export const VersionBodySchema = z.strictObject({ version: z.number().int().positive() });

export const IdParamSchema = uuid;
