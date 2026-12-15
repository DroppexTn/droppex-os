// Charge les données de référence et le compte admin : `pnpm db:seed` (DAT §6, §16).
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { seedDefaultAdmin, seedReference } from './seed-reference.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante');

/** Mot de passe du compte admin (décision n° 41) ; remplaçable par SEED_DEFAULT_PASSWORD. */
const DEFAULT_PASSWORD = 'Admin123??';
const password = process.env.SEED_DEFAULT_PASSWORD || DEFAULT_PASSWORD;

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  const report = [...(await seedReference(prisma)), ...(await seedDefaultAdmin(prisma, password))];
  for (const line of report) console.log(`seed : ${line}`);
  if (process.env.NODE_ENV === 'production' && password === DEFAULT_PASSWORD) {
    console.warn(
      'ATTENTION : compte admin avec le mot de passe public du dépôt. ' +
        'Le changer dès la première connexion (POST /api/v1/auth/password).',
    );
  }
} finally {
  await prisma.$disconnect();
}
