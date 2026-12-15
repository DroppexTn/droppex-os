import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { normalizeEmail, normalizePhone } from '../../modules/identity/domain/identifiers.js';
import { defaultMfaFor } from '../../modules/identity/domain/mfa-default.js';
import { requiredScopeKind } from '../../modules/identity/domain/role-scope.js';
import { hashSeedPassword, readJson } from '../seed-reference.js';

/** Fichier des comptes de démo : rôle livré, nom, e-mail, mobile tunisien, agences (vide = global). */
const DemoUsersSchema = z.object({
  source: z.string(),
  users: z.array(
    z.object({
      role: z.string(),
      displayName: z.string().min(2).max(120),
      email: z.email(),
      phone: z.string().regex(/^\d{8}$/),
      branches: z.array(z.string()),
    }),
  ),
});
export type DemoUsers = z.infer<typeof DemoUsersSchema>;

export function readDemoUsers(file = 'demo/users.json'): DemoUsers {
  return DemoUsersSchema.parse(readJson<unknown>(file));
}

/**
 * Données de DÉMONSTRATION, hors production : dans chacune des 8 agences, un compte par rôle d'agence
 * (Chef Dépôt, Magasinier, Agent Dispatch, Caissier d'agence, Commercial, Chauffeur Linehaul) et 8
 * livreurs ; un compte par rôle global (décision n° 95).
 * Le périmètre respecte le type imposé par le rôle (décision n° 59) : global sans agence, une seule
 * agence, ou plusieurs ; sinon erreur. 2FA selon la sensibilité du rôle (décisions n° 55 et 56).
 * Idempotent : un compte dont l'e-mail existe n'est jamais modifié ; un téléphone déjà pris par un
 * autre compte n'est pas repris (compte créé sans téléphone). Audit `identity.user.created`,
 * `via: 'demo'`.
 */
export async function seedDemoUsers(
  prisma: PrismaClient,
  password: string,
  data: DemoUsers = readDemoUsers(),
): Promise<string[]> {
  const passwordHash = await hashSeedPassword(password);
  let created = 0;
  let existing = 0;
  const phonesTaken: string[] = [];

  for (const entry of data.users) {
    const email = normalizeEmail(entry.email);
    if (await prisma.user.findUnique({ where: { email } })) {
      existing++;
      continue;
    }
    const role = await prisma.role.findFirst({ where: { code: entry.role, deletedAt: null } });
    if (!role) throw new Error(`Rôle inconnu : ${entry.role} (lancer pnpm db:seed)`);
    const kind = requiredScopeKind([role]);
    const branches = await prisma.branch.findMany({
      where: { code: { in: entry.branches }, deletedAt: null, archivedAt: null },
    });
    if (branches.length !== entry.branches.length) {
      throw new Error(
        `Agence introuvable pour le rôle ${entry.role} : ${entry.branches.join(', ')}`,
      );
    }
    const valid =
      kind === 'GLOBAL'
        ? branches.length === 0
        : kind === 'SINGLE_BRANCH'
          ? branches.length === 1
          : branches.length >= 1;
    if (!valid) throw new Error(`Périmètre ${kind} non respecté pour le rôle ${entry.role}`);
    const scopes =
      kind === 'GLOBAL'
        ? [{ scopeType: 'GLOBAL' as const }]
        : branches.map((b) => ({ scopeType: 'BRANCH' as const, scopeId: b.id }));

    let phone = normalizePhone(entry.phone);
    if (phone && (await prisma.user.findUnique({ where: { phone } }))) {
      phonesTaken.push(entry.role);
      phone = null;
    }
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          audience: role.audience,
          email,
          phone,
          displayName: entry.displayName,
          passwordHash,
          mfaEnabled: defaultMfaFor([role]),
          roles: { create: { roleId: role.id } },
          scopes: { create: scopes },
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'identity.user.created',
          targetType: 'user',
          targetId: user.id,
          after: { role: role.code, scope: scopes.map((s) => s.scopeType), via: 'demo' },
        },
      });
    });
    created++;
  }

  const report = [`comptes de démo : ${created} créés, ${existing} déjà présents`];
  if (phonesTaken.length > 0) {
    report.push(
      `téléphone déjà pris, compte créé sans téléphone (rôles) : ${phonesTaken.join(', ')}`,
    );
  }
  return report;
}
