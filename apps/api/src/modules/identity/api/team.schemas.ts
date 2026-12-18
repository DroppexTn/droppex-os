import { z } from 'zod';
import { LocaleSchema } from './identity.schemas.js';
import {
  DisplayNameSchema,
  EmailSchema,
  IssueCredentialsBodySchema,
  PhoneSchema,
  VersionBodySchema,
} from './admin.schemas.js';
import { TeamMemberSchema } from '../public/team-member.js';

// Équipe d'un compte Pro Sender (DS-04 §3, DAT §8 `/team`, décision n° 106). Entrées : z.strictObject.

export { IdParamSchema, VersionBodySchema, VersionQuerySchema } from './admin.schemas.js';
export { TeamMemberListSchema, TeamMemberSchema } from '../public/team-member.js';
export type { TeamMemberDto } from '../public/team-member.js';

const version = VersionBodySchema.shape.version;

/** Profil attribuable à un collaborateur (DS-04 §3.1) */
export const TeamRoleSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  /** Affectable à des boutiques (ligne 9 « selon affectation ») ; sinon toutes les boutiques */
  assignable: z.boolean(),
});
export type TeamRoleDto = z.infer<typeof TeamRoleSchema>;
export const TeamRoleListSchema = z.array(TeamRoleSchema);

const SubAccountIdsSchema = z.array(z.uuid()).max(50);

export const CreateTeamMemberBodySchema = z
  .strictObject({
    displayName: DisplayNameSchema,
    email: EmailSchema.optional(),
    phone: PhoneSchema.optional(),
    locale: LocaleSchema.default('fr'),
    /**
     * Décisions n° 61 et 102 : mot de passe provisoire généré par le serveur, envoyé à l'adresse du
     * collaborateur (`EMAIL`, e-mail obligatoire) ou renvoyé une seule fois (`COPY`)
     */
    credentialsDelivery: z.enum(['EMAIL', 'COPY']),
    /** Profil (`GET /team/roles`) */
    roleId: z.uuid(),
    /** Boutiques affectées (profil affectable seulement) ; vide = toutes les boutiques */
    subAccountIds: SubAccountIdsSchema.default([]),
  })
  .refine((body) => body.email !== undefined || body.phone !== undefined, {
    message: 'E-mail ou téléphone obligatoire',
    path: ['email'],
  });
export type CreateTeamMemberBody = z.infer<typeof CreateTeamMemberBodySchema>;

/** Collaborateur créé : mot de passe provisoire renvoyé seulement pour `COPY`, une seule fois */
export const CreatedTeamMemberSchema = TeamMemberSchema.extend({ password: z.string().nullable() });
export type CreatedTeamMemberDto = z.infer<typeof CreatedTeamMemberSchema>;

export const UpdateTeamMemberBodySchema = z.strictObject({
  version,
  displayName: DisplayNameSchema.optional(),
  /** null retire l'e-mail */
  email: EmailSchema.nullable().optional(),
  /** null retire le téléphone */
  phone: PhoneSchema.nullable().optional(),
  locale: LocaleSchema.optional(),
});
export type UpdateTeamMemberBody = z.infer<typeof UpdateTeamMemberBodySchema>;

/** Profil et boutiques affectées, changés ensemble (sessions coupées, DAT §10) */
export const SetTeamAccessBodySchema = z.strictObject({
  version,
  roleId: z.uuid(),
  subAccountIds: SubAccountIdsSchema.default([]),
});
export type SetTeamAccessBody = z.infer<typeof SetTeamAccessBodySchema>;

export { IssueCredentialsBodySchema };
export type { IssueCredentialsBody } from './admin.schemas.js';

export const IssuedTeamCredentialsSchema = z.object({
  member: TeamMemberSchema,
  /** Mot de passe provisoire : renvoyé seulement pour `COPY`, jamais relisible ensuite */
  password: z.string().nullable(),
});
export type IssuedTeamCredentialsDto = z.infer<typeof IssuedTeamCredentialsSchema>;
