import { createHash, randomUUID } from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  isAssignableProfile,
  TEAM_PROFILES,
  teamScopes,
  type TeamProfile,
} from '../../modules/identity/domain/team-rules.js';
import { hashSeedPassword } from '../seed-reference.js';
import {
  prng,
  readDemoAccounts,
  slug,
  type DemoAccountsPools,
  type DemoStorage,
} from './seed-demo-accounts.js';

/** Boutiques créées pour chaque compte Pro de démo */
const SHOPS_PER_ACCOUNT = 10;

/** Une boutique sur quatre sans logo : la démo montre aussi la vignette de remplacement */
const hasLogo = (rank: number) => rank % 4 !== 3;

/** Couleurs des logos de démo */
const LOGO_COLORS = [
  '#EA580C',
  '#0F766E',
  '#7C3AED',
  '#BE123C',
  '#1D4ED8',
  '#A16207',
  '#15803D',
  '#0E7490',
  '#9333EA',
  '#B45309',
];

/**
 * Boutiques affectées par profil, en rangs dans les boutiques actives du compte (DS-04 §3.1
 * ligne 9) ; vide = toutes les boutiques. Confirmateur sur trois boutiques, Magasinier sur deux
 * (provisoire, faute d'entrepôts, décision n° 106), Agent SAV sans affectation, Comptable jamais
 * affecté (« toutes boutiques »).
 */
const DEMO_ASSIGNMENTS: Record<TeamProfile, readonly number[]> = {
  PRO_CONFIRMATEUR: [0, 1, 2],
  PRO_MAGASINIER: [3, 4],
  PRO_AGENT_SAV: [],
  PRO_COMPTABLE: [],
};

/** Logo « de démo » : initiales du nom sur fond de couleur, jamais un vrai logo de marque */
async function demoLogo(name: string, color: string): Promise<Buffer> {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
    <rect width="256" height="256" rx="56" fill="${color}"/>
    <text x="128" y="128" dy="0.35em" font-family="Arial" font-size="104" font-weight="700" fill="#FFFFFF" text-anchor="middle">${initials}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Graine stable par compte : mêmes noms au second passage sur la même base */
const seedOf = (id: string) => createHash('sha256').update(id).digest().readUInt32BE(0);

/**
 * Données de DÉMONSTRATION, hors production : chaque compte **Pro Sender** reçoit ses boutiques
 * (10 par défaut, nom commercial et logo, décision n° 104) et son équipe, un collaborateur par
 * profil de DS-04 §3.1 (Confirmateur, Magasinier, Agent SAV, Comptable ; décision n° 106), comme
 * le gérant les créerait depuis le portail : boutiques créées par le gérant, noms uniques dans le
 * compte, logos dans S3 rattachés dans `platform.files` (usage `SUB_ACCOUNT_LOGO`) ; collaborateurs
 * `MERCHANT` au périmètre du compte et de leurs boutiques affectées (`teamScopes`), mot de passe
 * du seed, 2FA désactivée, désactivés si le compte l'est (décision n° 79). E-mails sur le
 * sous-domaine `equipe.` du domaine fictif : jamais confondus avec ceux des propriétaires.
 * Les comptes Lite ne reçoivent rien (fonctions gelées, décisions n° 105 et 107).
 * Un compte qui a déjà une boutique (même supprimée) garde les siennes ; un compte qui a déjà un
 * collaborateur (même supprimé) garde son équipe : rien n'est jamais modifié ni recréé.
 * Lancer après `seedDemoAccounts`.
 */
export async function seedDemoProAccounts(
  prisma: PrismaClient,
  storage: DemoStorage,
  password: string,
  options: { shopsPerAccount?: number; pools?: DemoAccountsPools; today?: string } = {},
): Promise<string[]> {
  const pools = options.pools ?? readDemoAccounts();
  const shopsPerAccount = options.shopsPerAccount ?? SHOPS_PER_ACCOUNT;
  const today = Date.parse(`${options.today ?? new Date().toISOString().slice(0, 10)}T18:00:00Z`);
  const teamDomain = `equipe.${pools.emailDomain}`;

  const roles = await prisma.role.findMany({ where: { code: { in: [...TEAM_PROFILES] } } });
  const roleOf = (code: TeamProfile) => {
    const role = roles.find((r) => r.code === code);
    if (!role) throw new Error(`Rôle ${code} absent : lancer pnpm db:seed`);
    return role;
  };
  const passwordHash = await hashSeedPassword(password);
  const accounts = await prisma.account.findMany({
    where: { offer: 'PRO', deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, businessName: true, ownerName: true, status: true, createdAt: true },
  });

  let shopsCreated = 0;
  let logos = 0;
  let membersCreated = 0;
  let accountsWithShops = 0;
  let accountsWithTeam = 0;
  let withoutOwner = 0;

  for (const account of accounts) {
    const owner = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        scopes: { some: { scopeType: 'ACCOUNT', scopeId: account.id } },
        roles: { some: { role: { code: 'PRO_GERANT' } } },
      },
      select: { id: true },
    });
    if (!owner) {
      withoutOwner++;
      continue;
    }
    const r = prng(seedOf(account.id));
    const at = (days: number) =>
      new Date(Math.min(today, account.createdAt.getTime() + days * 86_400_000));

    // --- Boutiques (DS-04 §10) : noms uniques dans le compte, sans tenir compte de la casse ---
    const hasShops = (await prisma.subAccount.count({ where: { accountId: account.id } })) > 0;
    const shops: { name: string; logo: Buffer | null; createdAt: Date }[] = [];
    if (hasShops) accountsWithShops++;
    else {
      const taken = new Set([account.businessName.toLowerCase()]);
      for (let rank = 0; shops.length < shopsPerAccount; rank++) {
        const name = r.chance(0.5)
          ? `${r.pick(pools.shopWords)} ${r.pick(pools.shopSuffixes)}`
          : `${r.pick(pools.shopPrefixes)} ${r.pick(pools.shopWords)}`;
        if (taken.has(name.toLowerCase())) continue;
        taken.add(name.toLowerCase());
        const index = shops.length;
        shops.push({
          name,
          logo: hasLogo(index)
            ? await demoLogo(name, LOGO_COLORS[index % LOGO_COLORS.length]!)
            : null,
          createdAt: at(1 + index),
        });
      }
    }

    // --- Équipe (DS-04 §3.1) : un collaborateur par profil ---
    const hasTeam =
      (await prisma.user.count({
        where: {
          scopes: { some: { scopeType: 'ACCOUNT', scopeId: account.id } },
          roles: { some: { role: { code: { in: [...TEAM_PROFILES] } } } },
        },
      })) > 0;
    if (hasTeam) accountsWithTeam++;
    if (hasShops && hasTeam) continue;

    // Logos envoyés avant la transaction (comme les pièces des comptes) : une image sans ligne en
    // cas d'échec reste seulement dans S3
    const logoFiles = new Map<number, { id: string; objectKey: string; buffer: Buffer }>();
    for (const [index, shop] of shops.entries()) {
      if (!shop.logo) continue;
      const id = randomUUID();
      const objectKey = `files/${shop.createdAt.getUTCFullYear()}/${id}`;
      await storage.client.send(
        new PutObjectCommand({
          Bucket: storage.bucket,
          Key: objectKey,
          Body: shop.logo,
          ContentType: 'image/png',
        }),
      );
      logoFiles.set(index, { id, objectKey, buffer: shop.logo });
    }

    // Noms des collaborateurs : différents du propriétaire et entre eux
    const names = new Set([account.ownerName]);
    const members = hasTeam
      ? []
      : TEAM_PROFILES.map((code, index) => {
          let displayName: string;
          let first: string;
          let last: string;
          do {
            first = r.pick(r.chance(0.5) ? pools.firstNames.women : pools.firstNames.men);
            last = r.pick(pools.lastNames);
            displayName = `${first} ${last}`;
          } while (names.has(displayName));
          names.add(displayName);
          return { code, displayName, base: slug(`${first}.${last}`), createdAt: at(15 + index) };
        });

    await prisma.$transaction(
      async (tx) => {
        for (const [index, shop] of shops.entries()) {
          const row = await tx.subAccount.create({
            data: {
              accountId: account.id,
              businessName: shop.name,
              createdBy: owner.id,
              createdAt: shop.createdAt,
            },
          });
          const file = logoFiles.get(index);
          if (file) {
            await tx.file.create({
              data: {
                id: file.id,
                bucket: storage.bucket,
                objectKey: file.objectKey,
                mime: 'image/png',
                size: file.buffer.length,
                sha256: createHash('sha256').update(file.buffer).digest('hex'),
                purpose: 'SUB_ACCOUNT_LOGO',
                linkedType: 'sub_account',
                linkedId: row.id,
                createdBy: owner.id,
                createdAt: shop.createdAt,
              },
            });
            await tx.subAccount.update({ where: { id: row.id }, data: { logoFileId: file.id } });
          }
          await tx.auditLog.create({
            data: {
              action: 'accounts.sub_account.created',
              targetType: 'sub_account',
              targetId: row.id,
              after: {
                accountId: account.id,
                businessName: shop.name,
                logo: file !== undefined,
                via: 'demo',
              },
            },
          });
        }

        // Boutiques actives du compte, dans leur ordre de création : celles d'avant comprises
        const active = await tx.subAccount.findMany({
          where: { accountId: account.id, deletedAt: null },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true },
        });
        for (const member of members) {
          const role = roleOf(member.code);
          const assigned = DEMO_ASSIGNMENTS[member.code].flatMap((rank) =>
            active[rank] ? [active[rank].id] : [],
          );
          if (assigned.length > 0 && !isAssignableProfile(member.code)) {
            throw new Error(`Profil ${member.code} non affectable (DS-04 §3.1 ligne 9)`);
          }
          let email = `${member.base}@${teamDomain}`;
          for (
            let n = 2;
            await tx.user.findUnique({ where: { email }, select: { id: true } });
            n++
          ) {
            email = `${member.base}${n}@${teamDomain}`;
          }
          const scopes = teamScopes(account.id, assigned);
          const user = await tx.user.create({
            data: {
              audience: 'MERCHANT',
              email,
              displayName: member.displayName,
              passwordHash,
              // Décision n° 79 : un compte désactivé coupe tous ses utilisateurs
              status: account.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE',
              mfaEnabled: false,
              createdBy: owner.id,
              createdAt: member.createdAt,
              roles: { create: [{ roleId: role.id }] },
              scopes: { create: scopes },
            },
          });
          // Ni adresse, ni téléphone, ni mot de passe dans l'audit (DAT §11)
          await tx.auditLog.create({
            data: {
              action: 'identity.user.created',
              targetType: 'user',
              targetId: user.id,
              after: {
                via: 'demo',
                accountId: account.id,
                audience: 'MERCHANT',
                roles: [{ id: role.id, code: role.code }],
                scopes: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })),
                hasEmail: true,
                hasPhone: false,
              },
            },
          });
        }
      },
      { timeout: 30_000 },
    );
    shopsCreated += shops.length;
    logos += logoFiles.size;
    membersCreated += members.length;
  }

  const report = [
    `comptes Pro de démo : ${accounts.length} ; boutiques : ${shopsCreated} créées (${logos} logos), ` +
      `${accountsWithShops} comptes déjà pourvus ; collaborateurs : ${membersCreated} créés, ` +
      `${accountsWithTeam} équipes déjà présentes`,
  ];
  if (withoutOwner > 0) report.push(`comptes Pro sans gérant, laissés de côté : ${withoutOwner}`);
  return report;
}
