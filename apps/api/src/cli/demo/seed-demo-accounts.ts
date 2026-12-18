import { createHash, randomUUID } from 'node:crypto';
import { PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { z } from 'zod';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import {
  isValidRib,
  legalIdentityProblems,
  requiredDocuments,
  type DocumentKind,
  type FiscalType,
  type PayoutMethod,
} from '../../modules/accounts/domain/account-rules.js';
import { normalizePhone } from '../../modules/identity/domain/identifiers.js';
import { hashSeedPassword, readJson } from '../seed-reference.js';

/** Listes servant à fabriquer les comptes clients de démo (`prisma/seed/demo/accounts.json`) */
const DemoAccountsSchema = z.object({
  source: z.string(),
  count: z.number().int().positive(),
  emailDomain: z.string(),
  branchWeights: z.record(z.string(), z.number().int().positive()),
  firstNames: z.object({ women: z.array(z.string()), men: z.array(z.string()) }),
  lastNames: z.array(z.string()),
  shopPrefixes: z.array(z.string()),
  shopWords: z.array(z.string()),
  shopSuffixes: z.array(z.string()),
  companyForms: z.array(z.string()),
  streets: z.array(z.string()),
  productNatures: z.array(z.string()),
  pickupLabels: z.array(z.string()),
});
export type DemoAccountsPools = z.infer<typeof DemoAccountsSchema>;

export function readDemoAccounts(file = 'demo/accounts.json'): DemoAccountsPools {
  return DemoAccountsSchema.parse(readJson<unknown>(file));
}

/** Stockage S3 des images de pièces (mêmes réglages que `StorageService`) */
export interface DemoStorage {
  client: S3Client;
  bucket: string;
}

/** Générateur pseudo-aléatoire à graine (mulberry32) : mêmes comptes à chaque passage */
export function prng(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const chance = (p: number) => next() < p;
  const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join('');
  return { int, pick, chance, digits };
}

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** RIB tunisien de démo à clé juste (décision n° 91) : 18 chiffres puis clé = 97 − (n × 100 mod 97) */
function demoRib(bank: string, rest16: string): string {
  const base = `${bank}${rest16}`;
  const key = 97n - ((BigInt(base) * 100n) % 97n);
  const rib = `${base}${String(key).padStart(2, '0')}`;
  if (!isValidRib(rib)) throw new Error('RIB de démo invalide');
  return rib;
}

/** Codes banque tunisiens courants (BIAT, STB, BNA, Attijari, UIB, BH, Amen, ATB…) */
const BANK_CODES = ['01', '03', '04', '05', '07', '08', '10', '11', '12', '14', '17', '25'];

const NOTES = [
  'Ramassage de préférence l’après-midi.',
  'Appeler le gérant avant chaque ramassage.',
  'Client recommandé par un autre marchand.',
  'Volume en hausse pendant le Ramadan et les soldes.',
  'Colis fragiles : prévoir un emballage renforcé.',
];

type Weighted<T> = readonly (readonly [T, number])[];
const weighted = <T>(r: ReturnType<typeof prng>, options: Weighted<T>): T => {
  let roll = r.int(
    1,
    options.reduce((sum, [, w]) => sum + w, 0),
  );
  for (const [value, weight] of options) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return options[0]![0];
};

/** Image « spécimen » d'une pièce, jamais une vraie pièce d'identité */
async function specimenImage(kind: DocumentKind): Promise<Buffer> {
  const title = { CIN: "Carte d'identité", PATENTE_RNE: 'Patente / RNE', RIB: 'Relevé RIB' }[kind];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400">
    <rect width="640" height="400" rx="24" fill="#FFF7ED" stroke="#EA580C" stroke-width="6"/>
    <text x="320" y="170" font-family="Arial" font-size="40" font-weight="700" fill="#9A3412" text-anchor="middle">${title}</text>
    <text x="320" y="240" font-family="Arial" font-size="28" fill="#EA580C" text-anchor="middle">SPÉCIMEN — DONNÉES DE DÉMONSTRATION</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/**
 * Données de DÉMONSTRATION, hors production : comptes clients réalistes (500 par défaut), répartis
 * sur les 8 agences, chacun avec son adresse de ramassage, son propriétaire (`MARCHAND_LITE` ou
 * `PRO_GERANT`, périmètre du compte, mot de passe du seed) et ses pièces (images « spécimen » dans S3).
 * Mêmes règles que la création par l'API : pièces légales selon le type fiscal et 18 ans révolus
 * (décisions n° 73 et 74), RIB à clé juste et copie du RIB en virement (n° 91), pièces exigées (n° 88),
 * délégation rattachée à l'agence par son circuit (n° 65), commercial responsable de l'agence (n° 93).
 * Génération déterministe ; un compte dont l'e-mail du propriétaire existe déjà n'est pas recréé.
 * Lancer après les circuits et les comptes du personnel (un Commercial par agence).
 */
export async function seedDemoAccounts(
  prisma: PrismaClient,
  storage: DemoStorage,
  password: string,
  options: { count?: number; pools?: DemoAccountsPools; today?: string } = {},
): Promise<string[]> {
  const pools = options.pools ?? readDemoAccounts();
  const count = options.count ?? pools.count;
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const r = prng(20261215);

  // Agences, commercial responsable et délégations desservies (par les circuits)
  const branches = [];
  for (const [code, weight] of Object.entries(pools.branchWeights)) {
    const branch = await prisma.branch.findFirst({
      where: { code, deletedAt: null, archivedAt: null },
    });
    if (!branch) throw new Error(`Agence ${code} absente : lancer pnpm db:seed`);
    const salesRep = await prisma.user.findFirst({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        roles: { some: { role: { code: 'COMMERCIAL' } } },
        scopes: { some: { scopeType: 'BRANCH', scopeId: branch.id } },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (!salesRep) throw new Error(`Aucun Commercial pour l'agence ${code}`);
    const delegations = await prisma.delegation.findMany({
      where: { archivedAt: null, defaultCircuit: { branchId: branch.id, deletedAt: null } },
      orderBy: { sourceName: 'asc' },
      select: { id: true, name: true, governorateId: true },
    });
    if (delegations.length === 0) throw new Error(`Agence ${code} sans circuit`);
    branches.push({ id: branch.id, code, weight, salesRepId: salesRep.id, delegations });
  }
  const ownerRoles = {
    LITE: await prisma.role.findUniqueOrThrow({ where: { code: 'MARCHAND_LITE' } }),
    PRO: await prisma.role.findUniqueOrThrow({ where: { code: 'PRO_GERANT' } }),
  };
  const passwordHash = await hashSeedPassword(password);
  const images: Partial<Record<DocumentKind, Buffer>> = {};

  const emails = new Set<string>();
  const businessNames = new Set<string>();
  let created = 0;
  let existing = 0;
  let phonesTaken = 0;
  let documents = 0;

  for (let i = 0; i < count; i++) {
    // --- Fabrication déterministe : tous les tirages ont lieu, même si le compte existe déjà ---
    const branch = weighted(
      r,
      branches.map((b) => [b, b.weight] as const),
    );
    const woman = r.chance(0.5);
    const first = r.pick(woman ? pools.firstNames.women : pools.firstNames.men);
    const last = r.pick(pools.lastNames);
    const ownerName = `${first} ${last}`;
    const fiscalType: FiscalType = r.chance(0.6) ? 'INDIVIDUAL' : 'COMPANY';
    const clientType = weighted(r, [
      ['E_COMMERCE', 70],
      ['B2B', 20],
      ['C2C', 10],
    ] as const);
    const offer = r.chance(clientType === 'B2B' ? 0.6 : 0.2) ? 'PRO' : 'LITE';
    const shopName =
      fiscalType === 'INDIVIDUAL' && r.chance(0.5)
        ? `${r.pick(pools.shopPrefixes)} ${first}`
        : `${r.pick(pools.shopWords)} ${r.pick(pools.shopSuffixes)}`;
    let businessName = shopName;
    for (let n = 2; businessNames.has(businessName); n++) businessName = `${shopName} ${n}`;
    businessNames.add(businessName);
    const base =
      fiscalType === 'COMPANY' ? `contact.${slug(businessName)}` : slug(`${first}.${last}`);
    let generatedEmail = `${base}@${pools.emailDomain}`;
    for (let n = 2; emails.has(generatedEmail); n++) {
      generatedEmail = `${base}${n}@${pools.emailDomain}`;
    }
    emails.add(generatedEmail);
    // Décision n° 98 : e-mail facultatif ; un compte sur dix sans e-mail, choisi par son rang pour
    // ne pas changer les tirages (les comptes déjà créés restent reconnus)
    const email = i % 10 === 9 ? null : generatedEmail;
    const prefixes = [
      '20',
      '21',
      '22',
      '23',
      '24',
      '25',
      '26',
      '27',
      '28',
      '29',
      '50',
      '52',
      '53',
      '54',
      '55',
      '56',
      '58',
      '90',
      '92',
      '93',
      '94',
      '95',
      '96',
      '97',
      '98',
      '99',
    ];
    const phone1 = normalizePhone(
      `${prefixes[i % prefixes.length]}3${String(i).padStart(5, '0')}`,
    )!;
    const phone2 = r.chance(0.3) ? normalizePhone(`7${r.digits(7)}`) : null;
    const delegation = r.pick(branch.delegations);
    const address = `${r.int(1, 180)} ${r.pick(pools.streets)}, ${delegation.name}`;
    const cin = fiscalType === 'INDIVIDUAL' ? `${r.pick(['0', '1'])}${r.digits(7)}` : null;
    const birthDate =
      fiscalType === 'INDIVIDUAL'
        ? `${r.int(1965, 2004)}-${String(r.int(1, 12)).padStart(2, '0')}-${String(r.int(1, 28)).padStart(2, '0')}`
        : null;
    const rneDigits = r.digits(7);
    const rneLetter = r.pick(['A', 'B', 'K', 'M', 'N', 'P']);
    const rne = fiscalType === 'COMPANY' ? `${rneDigits}${rneLetter}` : null;
    const patente = fiscalType === 'COMPANY' ? `${rneDigits}/${rneLetter}/M/000` : null;
    const legalName =
      fiscalType === 'COMPANY' ? `${businessName} ${r.pick(pools.companyForms)}` : null;
    const billingMode =
      clientType === 'B2B' ? 'MONTHLY' : r.chance(0.1) ? ('PREPAID' as const) : ('DIRECT' as const);
    // DS-07 §3.1, décision n° 97 : pack de 50, 100 ou 200 livraisons en Pack Prépayé. Déduit du
    // rang, sans nouveau tirage, pour ne pas changer les comptes des versions précédentes
    const prepaidBalance = billingMode === 'PREPAID' ? ([50, 100, 200] as const)[i % 3]! : null;
    const payoutMethod: PayoutMethod = r.chance(clientType === 'B2B' ? 0.8 : 0.35)
      ? 'BANK_TRANSFER'
      : 'CASH';
    const rib = demoRib(r.pick(BANK_CODES), r.digits(16));
    // Ancien tirage de la taille par défaut, retirée du compte (décision n° 99) : gardé sans usage
    // pour ne pas décaler la suite des tirages, donc les comptes des versions précédentes
    weighted(r, [
      ['P', 45],
      ['M', 35],
      ['G', 15],
      ['TG', 5],
    ] as const);
    const deliveryCostMillimes =
      clientType === 'B2B' ? 6_500 : offer === 'PRO' ? r.pick([7_000, 7_500]) : 8_000;
    const returnCostMillimes = offer === 'PRO' ? 2_500 : 3_000;
    // Suppléments de taille des cahiers (DS-03 §4.2, DS-08 §3.2 ; décision n° 99)
    const mediumSupplementMillimes = 3_000;
    const largeSupplementMillimes = 6_000;
    const socialLinks =
      clientType === 'E_COMMERCE'
        ? [
            { network: 'FACEBOOK', url: `https://www.facebook.com/${slug(businessName)}` },
            {
              network: 'INSTAGRAM',
              url: `https://www.instagram.com/${slug(businessName).replaceAll('-', '_')}`,
            },
            ...(r.chance(0.3)
              ? [{ network: 'TIKTOK', url: `https://www.tiktok.com/@${slug(businessName)}` }]
              : []),
          ]
        : [];
    const productNature =
      clientType === 'C2C' && r.chance(0.5) ? null : r.pick(pools.productNatures);
    const note = r.chance(0.15) ? r.pick(NOTES) : null;
    const status = r.chance(0.05) ? ('DISABLED' as const) : ('ACTIVE' as const);
    const createdAt = new Date(Date.parse(`${today}T09:00:00Z`) - r.int(1, 540) * 86_400_000);
    const extraPickups =
      offer === 'PRO'
        ? Array.from({ length: r.int(0, 2) }, () => ({
            label: r.pick(pools.pickupLabels),
            delegation: r.pick(branch.delegations),
            number: r.int(1, 180),
            street: r.pick(pools.streets),
          }))
        : [];

    // Mêmes contrôles que l'API (décisions n° 73, 74)
    if (legalIdentityProblems({ fiscalType, cin, birthDate, rne }, today).length > 0) {
      throw new Error('Compte de démo invalide (pièces légales)');
    }

    // --- Écriture ---
    // Compte déjà créé : reconnu par l'e-mail du propriétaire, ou par son téléphone 1 (unique pour
    // chaque rang) ; un compte créé avant la décision n° 98 avec un e-mail est donc reconnu aussi
    const already =
      (email && (await prisma.user.findUnique({ where: { email }, select: { id: true } }))) ||
      (await prisma.account.findFirst({
        where: { phone1, deletedAt: null },
        select: { id: true },
      }));
    if (already) {
      existing++;
      continue;
    }
    if (await prisma.user.findUnique({ where: { phone: phone1 }, select: { id: true } })) {
      phonesTaken++;
      continue;
    }
    // Pièces exigées (décisions n° 88 et 91) : images envoyées avant la transaction ; une image
    // sans ligne en cas d'échec reste seulement dans S3
    const kinds = requiredDocuments(fiscalType, payoutMethod);
    const files: { kind: DocumentKind; row: Prisma.FileUncheckedCreateInput & { id: string } }[] =
      [];
    for (const kind of kinds) {
      const buffer = (images[kind] ??= await specimenImage(kind));
      const id = randomUUID();
      const objectKey = `files/${createdAt.getUTCFullYear()}/${id}`;
      await storage.client.send(
        new PutObjectCommand({
          Bucket: storage.bucket,
          Key: objectKey,
          Body: buffer,
          ContentType: 'image/png',
        }),
      );
      files.push({
        kind,
        row: {
          id,
          bucket: storage.bucket,
          objectKey,
          mime: 'image/png',
          size: buffer.length,
          sha256: createHash('sha256').update(buffer).digest('hex'),
          purpose: 'ACCOUNT_DOCUMENT' as const,
          createdBy: branch.salesRepId,
          createdAt,
        },
      });
    }

    await prisma.$transaction(async (tx) => {
      const account = await tx.account.create({
        data: {
          offer,
          status,
          branchId: branch.id,
          salesRepId: branch.salesRepId,
          governorateId: delegation.governorateId,
          delegationId: delegation.id,
          ownerName,
          businessName,
          legalName,
          address,
          phone1,
          phone2,
          email,
          fiscalType,
          patente,
          rne,
          cin,
          birthDate: birthDate ? new Date(`${birthDate}T00:00:00Z`) : null,
          clientType,
          productNature,
          billingMode,
          prepaidBalance,
          deliveryCostMillimes: BigInt(deliveryCostMillimes),
          returnCostMillimes: BigInt(returnCostMillimes),
          mediumSupplementMillimes: BigInt(mediumSupplementMillimes),
          largeSupplementMillimes: BigInt(largeSupplementMillimes),
          payoutMethod,
          rib: payoutMethod === 'BANK_TRANSFER' ? rib : null,
          socialLinks,
          note,
          createdBy: branch.salesRepId,
          createdAt,
          pickupAddresses: {
            create: [
              { label: null, address, delegationId: delegation.id },
              ...extraPickups.map((p) => ({
                label: p.label,
                address: `${p.number} ${p.street}, ${p.delegation.name}`,
                delegationId: p.delegation.id,
              })),
            ].map((p) => ({ ...p, createdBy: branch.salesRepId, createdAt })),
          },
        },
      });
      for (const file of files) {
        await tx.file.create({
          data: { ...file.row, linkedType: 'account', linkedId: account.id },
        });
        await tx.accountDocument.create({
          data: {
            accountId: account.id,
            kind: file.kind,
            fileId: file.row.id,
            createdBy: branch.salesRepId,
            createdAt,
          },
        });
      }
      const owner = await tx.user.create({
        data: {
          audience: 'MERCHANT',
          email,
          phone: phone1,
          displayName: ownerName,
          passwordHash,
          status,
          mfaEnabled: false,
          createdBy: branch.salesRepId,
          createdAt,
          roles: { create: [{ roleId: ownerRoles[offer].id }] },
          scopes: { create: [{ scopeType: 'ACCOUNT', scopeId: account.id }] },
        },
      });
      // Ni CIN, ni RIB, ni téléphone, ni e-mail dans l'audit (DAT §11, décision n° 80)
      await tx.auditLog.createMany({
        data: [
          {
            action: 'accounts.account.created',
            targetType: 'account',
            targetId: account.id,
            after: {
              offer,
              branchId: branch.id,
              salesRepId: branch.salesRepId,
              fiscalType,
              clientType,
              billingMode,
              prepaidBalance,
              payoutMethod,
              documents: kinds,
              via: 'demo',
            },
          },
          {
            action: 'identity.user.created',
            targetType: 'user',
            targetId: owner.id,
            after: {
              audience: 'MERCHANT',
              roles: [{ id: ownerRoles[offer].id, code: ownerRoles[offer].code }],
              scopes: [{ scopeType: 'ACCOUNT', scopeId: account.id }],
              via: 'demo',
            },
          },
        ],
      });
    });
    created++;
    documents += files.length;
  }

  const report = [
    `comptes clients de démo : ${created} créés (${documents} pièces), ${existing} déjà présents`,
  ];
  if (phonesTaken > 0)
    report.push(`comptes clients non créés, téléphone déjà pris : ${phonesTaken}`);
  return report;
}
