import { z } from 'zod';
import { BRANCH_KINDS, CIRCUIT_ZONES, WEEKDAYS } from '../domain/geo.js';

// Formats des routes du référentiel géographique (règle d'or n° 8). Entrées : z.strictObject.

const uuid = z.uuid();
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const weekday = z
  .number()
  .int()
  .refine((d) => (WEEKDAYS as readonly number[]).includes(d), 'jour ISO 1 à 7');
/** Code court en majuscules (ex. SOU, TUN-04) */
const code = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^[A-Z0-9-]+$/, 'majuscules, chiffres et tirets');
const name = z.string().trim().min(2).max(120);

export const GovernorateSchema = z.object({ id: uuid, code: z.string(), name: z.string() });

export const DelegationSchema = z.object({
  id: uuid,
  governorateId: uuid,
  name: z.string(),
  centerLat: z.number().nullable(),
  centerLng: z.number().nullable(),
  branchId: uuid.nullable(),
  defaultCircuitId: uuid.nullable(),
  version: z.number().int(),
});
export type DelegationDto = z.infer<typeof DelegationSchema>;

export const DelegationSearchQuerySchema = z.strictObject({
  q: z.string().trim().min(2).max(60),
  governorateCode: z.string().trim().max(10).optional(),
});

export const UpdateDelegationBodySchema = z.strictObject({
  version: z.number().int().positive(),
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
  code,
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
