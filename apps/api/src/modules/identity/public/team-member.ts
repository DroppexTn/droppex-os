import { z } from 'zod';
import { LocaleSchema } from '../api/identity.schemas.js';

/**
 * Membre de l'équipe d'un compte client (DS-04 §3, décision n° 106), tel que le portail (`/team`) et
 * le back-office (`GET /accounts/{id}/team`, module `accounts`) le lisent. Dans `public/` : le seul
 * schéma d'`identity` qu'un autre module importe.
 */
export const TeamMemberSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  status: z.enum(['ACTIVE', 'DISABLED']),
  locale: LocaleSchema,
  /** Propriétaire du compte (Marchand Lite ou Gérant Pro) : listé, jamais géré par l'équipe */
  owner: z.boolean(),
  /** Profil du collaborateur (DS-04 §3.1) ; null pour le propriétaire */
  role: z.object({ id: z.uuid(), code: z.string().nullable(), name: z.string() }).nullable(),
  /** Boutiques affectées (périmètre `SUB_ACCOUNT`, DS-04 §3.1 ligne 9) ; vide = toutes */
  subAccountIds: z.array(z.uuid()),
  lastLoginAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  version: z.number().int(),
});
export type TeamMemberDto = z.infer<typeof TeamMemberSchema>;

export const TeamMemberListSchema = z.array(TeamMemberSchema);
