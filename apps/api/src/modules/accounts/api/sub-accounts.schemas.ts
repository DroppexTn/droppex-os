import { z } from 'zod';
import { SUB_ACCOUNT_NAME_MAX, SUB_ACCOUNT_NAME_MIN } from '../domain/sub-account-rules.js';

// Formats des routes des sous-comptes (boutiques) d'un compte Pro (règle d'or n° 8 ; DS-04 §10.1,
// DAT §8 `/sub-accounts`, décisions n° 104 et 105). Entrées : z.strictObject (champ inconnu = 400).

const uuid = z.uuid();

/** Création d'une boutique : nom commercial et, au choix, un logo déjà envoyé (`POST …/files`) */
export const SubAccountBodySchema = z.strictObject({
  businessName: z.string().trim().min(SUB_ACCOUNT_NAME_MIN).max(SUB_ACCOUNT_NAME_MAX),
  logoFileId: uuid.nullable().optional(),
});
export type SubAccountBody = z.infer<typeof SubAccountBodySchema>;

/** Modification partielle : `logoFileId: null` retire le logo, un identifiant le remplace */
export const UpdateSubAccountBodySchema = SubAccountBodySchema.partial().extend({
  version: z.number().int().positive(),
});
export type UpdateSubAccountBody = z.infer<typeof UpdateSubAccountBodySchema>;

export const SubAccountIdParamSchema = uuid;

// Réponses

/** Boutique d'un compte Pro ; le logo se lit par `GET …/{id}/logo` */
export const SubAccountSchema = z.object({
  id: uuid,
  accountId: uuid,
  businessName: z.string(),
  logo: z.object({ mime: z.string(), size: z.number().int() }).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  version: z.number().int(),
});
export type SubAccountDto = z.infer<typeof SubAccountSchema>;

/** Toutes les boutiques visibles du compte (aucun cahier ne borne leur nombre : pas de pagination) */
export const SubAccountListSchema = z.array(SubAccountSchema);
