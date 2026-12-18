// Données de démonstration réalistes : `pnpm db:seed:demo`, après `pnpm db:seed`. Jamais en production.
// Étapes : circuits et rattachement des délégations, comptes du personnel et livreurs (par agence),
// puis 500 comptes clients avec leur propriétaire et leurs pièces (images « spécimen » dans S3),
// enfin les boutiques (10 par compte) et l’équipe (un collaborateur par profil) de chaque compte Pro.
import { S3Client } from '@aws-sdk/client-s3';
import { PrismaPg } from '@prisma/adapter-pg';
import { Redis } from 'ioredis';
import { PrismaClient } from '../generated/prisma/client.js';
import { GEO_CACHE_VERSION_KEY } from '../modules/geo/application/geo-cache.js';
import { seedDemoAccounts } from './demo/seed-demo-accounts.js';
import { seedDemoCircuits } from './demo/seed-demo-circuits.js';
import { seedDemoProAccounts } from './demo/seed-demo-pro-accounts.js';
import { seedDemoUsers } from './demo/seed-demo-users.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Données de démo refusées en production (NODE_ENV=production)');
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante');

/** Mot de passe des comptes de démo : celui du compte admin du seed (décision n° 41). */
const password = process.env.SEED_DEFAULT_PASSWORD || 'Admin123??';

/** Stockage des pièces : mêmes variables et réglages que `StorageService` (core/storage) */
function demoStorage() {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error('Variables S3_* manquantes (pnpm infra:up)');
  }
  const client = new S3Client({
    endpoint: S3_ENDPOINT,
    region: S3_REGION || 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
  });
  return { client, bucket: S3_BUCKET };
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const storage = demoStorage();
try {
  if ((await prisma.branch.count()) === 0) {
    throw new Error('Référentiel absent : lancer pnpm db:seed d’abord');
  }
  const report = [
    ...(await seedDemoCircuits(prisma)),
    ...(await seedDemoUsers(prisma, password)),
    ...(await seedDemoAccounts(prisma, storage, password)),
    ...(await seedDemoProAccounts(prisma, storage, password)),
  ];
  for (const line of report) console.log(`demo : ${line}`);
} finally {
  storage.client.destroy();
  await prisma.$disconnect();
}

// Le référentiel a changé sans passer par l'API : cache geo invalidé (DAT §9)
if (process.env.REDIS_URL) {
  const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, lazyConnect: true });
  try {
    await redis.connect();
    await redis.incr(GEO_CACHE_VERSION_KEY);
  } catch {
    console.warn('demo : cache du référentiel non invalidé (Redis injoignable)');
  } finally {
    redis.disconnect();
  }
} else {
  console.warn('demo : REDIS_URL absente, cache du référentiel non invalidé');
}
