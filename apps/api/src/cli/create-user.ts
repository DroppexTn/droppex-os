// Crée un compte et lui attribue un rôle livré et un périmètre, sans passer par l'API.
// Sert au premier Super Admin et au développement, tant que l'administration des accès attend AV-39.
//
//   pnpm --filter @droppex/api user:create --email a@b.tn --name "Nom" --role SUPER_ADMIN --scope GLOBAL
//   pnpm --filter @droppex/api user:create --email c@d.tn --name "Nom" --role CHEF_DEPOT --scope BRANCH --branch SOUSSE
//
// Double authentification (décision n° 49) : --mfa role (par défaut, selon le rôle), on ou off.
// Le choix on / off est gardé même si le rôle change ensuite.
//
// Le mot de passe est lu sur l'entrée standard (jamais en argument : il resterait dans l'historique).
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { normalizeEmail, normalizePhone } from '../modules/identity/domain/identifiers.js';
import { isMfaRequired, type MfaPolicy } from '../modules/identity/domain/mfa-policy.js';
import { checkPassword } from '../modules/identity/domain/password-policy.js';
import { SYSTEM_ROLES } from '../modules/identity/public/system-roles.js';
import { IdentitySettings } from '../modules/identity/application/identity.settings.js';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    phone: { type: 'string' },
    name: { type: 'string' },
    role: { type: 'string' },
    scope: { type: 'string' },
    branch: { type: 'string', multiple: true },
    mfa: { type: 'string', default: 'role' },
  },
});

const MFA_OPTIONS: Record<string, MfaPolicy> = { role: 'ROLE', on: 'ENABLED', off: 'DISABLED' };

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
const mfaPolicy = MFA_OPTIONS[values.mfa] ?? fail('--mfa : role, on ou off');
const mfaRequired = isMfaRequired(mfaPolicy, role.mfaRequired);
// Le code de la double authentification part par e-mail (décision n° 48)
if (mfaRequired && !email)
  fail(
    `--email obligatoire : double authentification ${mfaPolicy === 'ENABLED' ? 'activée' : `exigée par le rôle ${role.code}`} (code envoyé par e-mail)`,
  );
if (mfaPolicy === 'DISABLED' && role.mfaRequired)
  console.error(
    `Attention : double authentification désactivée pour le rôle ${role.code}, qui l’exige par défaut. Choix tracé dans l’audit.`,
  );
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
  // Longueur minimale : paramètre (règle d'or n° 7), valeur stockée ou valeur par défaut
  const setting = IdentitySettings.passwordMinLength;
  const stored = await prisma.setting.findFirst({
    where: { key: setting.key, scopeType: 'GLOBAL', effectiveFrom: { lte: new Date() } },
    orderBy: { effectiveFrom: 'desc' },
  });
  const parsed = setting.schema.safeParse(stored?.value);
  const violations = checkPassword(password, parsed.success ? parsed.data : setting.defaultValue, [
    email,
    phone,
  ]);
  if (violations.length > 0) fail(`Mot de passe refusé : ${violations.join(', ')}`);

  const savedRole = await prisma.role.findUnique({ where: { code: role.code } });
  if (!savedRole) fail('Rôle absent de la base : lancer `db:seed` d’abord');
  const branches =
    scope === 'BRANCH'
      ? await prisma.branch.findMany({ where: { code: { in: values.branch } } })
      : [];
  if (scope === 'BRANCH' && branches.length !== values.branch!.length) fail('Agence inconnue');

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
        mfaPolicy,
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
          mfa: mfaPolicy,
          mfaRequired,
          via: 'cli',
        },
      },
    });
    return created;
  });
  console.log(
    `Compte créé (${user.id}), rôle ${role.code} : double authentification ${mfaRequired ? 'active (code envoyé par e-mail à chaque connexion)' : 'inactive'}${mfaPolicy === 'ROLE' ? ', selon le rôle' : ', choisie à la création'}`,
  );
} finally {
  await prisma.$disconnect();
}
