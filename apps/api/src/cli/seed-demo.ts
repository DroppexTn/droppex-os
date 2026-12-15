// Données de démonstration réalistes : `pnpm db:seed:demo`, après `pnpm db:seed`. Jamais en production.
// Étapes : circuits et rattachement des délégations (les autres données viendront ensuite).
import { PrismaPg } from '@prisma/adapter-pg';
import { Redis } from 'ioredis';
import { PrismaClient } from '../generated/prisma/client.js';
import { GEO_CACHE_VERSION_KEY } from '../modules/geo/application/geo-cache.js';
import { seedDemoCircuits } from './demo/seed-demo-circuits.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Données de démo refusées en production (NODE_ENV=production)');
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  if ((await prisma.branch.count()) === 0) {
    throw new Error('Référentiel absent : lancer pnpm db:seed d’abord');
  }
  const report = await seedDemoCircuits(prisma);
  for (const line of report) console.log(`demo : ${line}`);
} finally {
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
