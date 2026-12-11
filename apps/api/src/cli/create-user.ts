// Crée un compte et lui attribue un rôle livré et un périmètre, sans passer par l'API.
// Sert au premier Super Admin et au développement, tant que l'administration des accès attend AV-39.
//
//   pnpm --filter @droppex/api user:create --email a@b.tn --name "Nom" --role SUPER_ADMIN --scope GLOBAL
//   pnpm --filter @droppex/api user:create --email c@d.tn --name "Nom" --role CHEF_DEPOT --scope BRANCH --branch SOUSSE
//
// 2FA du compte (décision n° 55) : --mfa on ou off ; sans --mfa, activée si le rôle est sensible
// (`roles.mfa_required` lu en base). Un changement de rôle ne la modifie pas ensuite.
//
// Mots de passe faibles (décision n° 60) : --weak-password règle le compte ; seule règle bloquante :
// `identity.weak_password_min_length`, le reste en avertissement.
//
// Le mot de passe est lu sur l'entrée standard (jamais en argument : il resterait dans l'historique).
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { normalizeEmail, normalizePhone } from '../modules/identity/domain/identifiers.js';
import { defaultMfaFor } from '../modules/identity/domain/mfa-default.js';
import { scopeMatchesKind } from '../modules/identity/domain/role-scope.js';
import { evaluatePassword } from '../modules/identity/domain/password-policy.js';
import { SYSTEM_ROLES } from '../modules/identity/public/system-roles.js';
import type { z } from 'zod';
import { IdentitySettings } from '../modules/identity/application/identity.settings.js';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    phone: { type: 'string' },
    name: { type: 'string' },
    role: { type: 'string' },
    scope: { type: 'string' },
    branch: { type: 'string', multiple: true },
    mfa: { type: 'string' },
    'weak-password': { type: 'boolean' },
  },
});

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const role = SYSTEM_ROLES.find((r) => r.code === values.role);
if (!role) fail(`--role obligatoire, parmi : ${SYSTEM_ROLES.map((r) => r.code).join(', ')}`);
if (!values.name) fail('--name obligatoire');
const email = values.email ? normalizeEmail(values.email) : null;
const phone = values.phone ? normalizePhone(values.phone) : null;
if (!email && !phone) fail('--email ou --phone obligatoire (téléphone tunisien à 8 chiffres)');
const mfaChoice =
  values.mfa === undefined
    ? undefined
    : values.mfa === 'on'
      ? true
      : values.mfa === 'off'
        ? false
        : fail('--mfa : on ou off');
const scope = values.scope ?? 'GLOBAL';
if (scope !== 'GLOBAL' && scope !== 'BRANCH')
  fail('--scope : GLOBAL ou BRANCH (les autres viendront avec leurs modules)');
if (scope === 'BRANCH' && !values.branch?.length)
  fail('--branch <code> obligatoire avec --scope BRANCH');

const reader = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
const password = (await reader.question('Mot de passe : ')).replace(/\r?\n$/, '');
reader.close();
const url = process.env.DATABASE_URL ?? fail('DATABASE_URL manquante');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  // Longueurs minimales : paramètres (règle d'or n° 7), valeur stockée ou valeur par défaut
  const readSetting = async (setting: {
    key: string;
    schema: z.ZodType<number>;
    defaultValue: number;
  }) => {
    const stored = await prisma.setting.findFirst({
      where: { key: setting.key, scopeType: 'GLOBAL', effectiveFrom: { lte: new Date() } },
      orderBy: { effectiveFrom: 'desc' },
    });
    const parsed = setting.schema.safeParse(stored?.value);
    return parsed.success ? parsed.data : setting.defaultValue;
  };
  // Décision n° 60 : mots de passe faibles autorisés sur le compte
  const weakPassword = values['weak-password'] === true;
  const { violations, warnings } = evaluatePassword(password, {
    weakAllowed: weakPassword,
    minLength: await readSetting(IdentitySettings.passwordMinLength),
    weakMinLength: await readSetting(IdentitySettings.weakPasswordMinLength),
    identifiers: [email, phone],
  });
  if (violations.length > 0) fail(`Mot de passe refusé : ${violations.join(', ')}`);
  if (warnings.length > 0)
    console.error(`Attention : mot de passe faible (${warnings.join(', ')})`);

  const savedRole = await prisma.role.findUnique({ where: { code: role.code } });
  if (!savedRole) fail('Rôle absent de la base : lancer `db:seed` d’abord');
  // Sensibilité du rôle enregistré (lecture seule, décision n° 55)
  const mfaProposed = defaultMfaFor([savedRole]);
  const mfaEnabled = mfaChoice ?? mfaProposed;
  // Le code de la 2FA part par e-mail (décision n° 48)
  if (mfaEnabled && !email) fail('--email obligatoire : 2FA activée (code envoyé par e-mail)');
  if (!mfaEnabled && mfaProposed)
    console.error(
      `Attention : 2FA désactivée pour le rôle sensible ${role.code}. Choix tracé dans l’audit.`,
    );
  const branches =
    scope === 'BRANCH'
      ? await prisma.branch.findMany({ where: { code: { in: values.branch }, deletedAt: null } })
      : [];
  if (scope === 'BRANCH' && branches.length !== values.branch!.length) fail('Agence inconnue');
  // Décision n° 58 : un livreur est rattaché à une seule agence
  if (role.audience === 'DRIVER' && (scope !== 'BRANCH' || branches.length !== 1))
    fail('Livreur : --scope BRANCH avec une seule --branch');
  // Décision n° 59 : périmètre imposé par le rôle enregistré
  const kind = savedRole.scopeKind;
  const rows =
    scope === 'GLOBAL'
      ? [{ scopeType: 'GLOBAL' as const, scopeId: null }]
      : branches.map((b) => ({ scopeType: 'BRANCH' as const, scopeId: b.id }));
  if (kind && !scopeMatchesKind(kind, rows))
    fail(
      `Périmètre imposé par le rôle ${role.code} : ${kind} (GLOBAL, MULTI_BRANCH : une ou plusieurs --branch, SINGLE_BRANCH : une seule --branch)`,
    );

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        audience: role.audience,
        email,
        phone,
        displayName: values.name!,
        passwordHash: await hash(password, {
          algorithm: 2,
          memoryCost: 19_456,
          timeCost: 2,
          parallelism: 1,
        }),
        passwordChangedAt: new Date(),
        mfaEnabled,
        weakPasswordAllowed: weakPassword,
        roles: { create: { roleId: savedRole.id } },
        scopes: {
          create:
            scope === 'GLOBAL'
              ? [{ scopeType: 'GLOBAL' }]
              : branches.map((b) => ({ scopeType: 'BRANCH' as const, scopeId: b.id })),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        action: 'identity.user.created',
        targetType: 'user',
        targetId: created.id,
        after: {
          role: role.code,
          scope,
          branches: branches.map((b) => b.code),
          mfaEnabled,
          mfaProposed,
          via: 'cli',
          weakPasswordAllowed: weakPassword,
          ...(warnings.length > 0 && { weakPassword: true }),
        },
      },
    });
    return created;
  });
  console.log(
    `Compte créé (${user.id}), rôle ${role.code} : 2FA ${mfaEnabled ? 'activée (code envoyé par e-mail à chaque connexion)' : 'désactivée'}`,
  );
} finally {
  await prisma.$disconnect();
}
