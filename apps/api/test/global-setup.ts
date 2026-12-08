// Prépare la base de test (`<base>_test`) : création si absente, migrations, données de référence.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedReference } from '../src/cli/seed-reference.js';

export default async function setup(): Promise<void> {
  const testUrl = process.env.DATABASE_URL;
  if (!testUrl?.includes('_test'))
    throw new Error('DATABASE_URL de test attendue (voir vitest.config.ts)');
  const url = new URL(testUrl);
  const database = url.pathname.slice(1);

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const admin = new PrismaClient({
    adapter: new PrismaPg({ connectionString: adminUrl.toString() }),
  });
  try {
    const existing = await admin.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${database}`;
    if (existing.length === 0)
      await admin.$executeRawUnsafe(`CREATE DATABASE "${database.replaceAll('"', '')}"`);
  } finally {
    await admin.$disconnect();
  }

  execSync('pnpm exec prisma migrate deploy', {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl }) });
  try {
    await seedReference(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
