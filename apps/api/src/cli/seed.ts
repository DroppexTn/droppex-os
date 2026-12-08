// Charge les données de référence : `pnpm --filter @droppex/api db:seed` (DAT §6, §16).
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { seedReference } from './seed-reference.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL manquante');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  for (const line of await seedReference(prisma)) console.log(`seed : ${line}`);
} finally {
  await prisma.$disconnect();
}
