// Prépare l'environnement des tests de bout en bout puis lance l'API (appelé par playwright.config.ts).
// 1. Base `<base>_e2e` recréée vide (jamais la base de développement), migrations, seed.
// 2. Comptes de test (outil `user:create`), paramètres de test.
// 3. API sur API_PORT, base Redis à part, seuls sites autorisés : le back-office et le portail des tests.
// Les variables viennent de infra/docker/.env (`pnpm infra:up`) ; rien n'est affiché.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Redis } from 'ioredis';
import pg from 'pg';
import {
  ACCOUNTS,
  API_PORT,
  E2E_PASSWORD,
  E2E_REDIS_DB,
  PORTAL_URL,
  VIEWPORTS,
  WEB_URL,
  mfaAccount,
  screenLockAccount,
  selfServiceAccount,
} from '../support/env.ts';

/** Même profondeur que dist/ : les chemins relatifs de l’API (seed, package.json) restent justes */
const OUT_DIR = 'dist-e2e';
const apiDir = fileURLToPath(new URL('../../apps/api/', import.meta.url));
const envFile = fileURLToPath(new URL('../../infra/docker/.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

function fail(message: string): never {
  console.error(`e2e : ${message}`);
  process.exit(1);
}

if (!process.env.DATABASE_URL || !process.env.REDIS_URL)
  fail('DATABASE_URL et REDIS_URL attendues : lancer `pnpm infra:up`');

const database = new URL(process.env.DATABASE_URL);
database.pathname = `${database.pathname}_e2e`;
const databaseName = database.pathname.slice(1);
// Garde-fou : seule une base dont le nom finit par _e2e est recréée
if (!/^[A-Za-z0-9_]+_e2e$/.test(databaseName)) fail('nom de base de test inattendu');
const adminDatabase = new URL(database);
adminDatabase.pathname = '/postgres';
const redis = new URL(process.env.REDIS_URL);
redis.pathname = `/${E2E_REDIS_DB}`;

const env: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_URL: database.toString(),
  REDIS_URL: redis.toString(),
  PORT: String(API_PORT),
  WEB_ORIGINS: `${WEB_URL},${PORTAL_URL}`,
  // Lien des e-mails d'accès des comptes clients (décision n° 70)
  PORTAL_URL,
  // Comptes du seed avec le mot de passe documenté (décision n° 41), quel que soit le .env
  SEED_DEFAULT_PASSWORD: '',
};

function run(
  step: string,
  command: string,
  args: string[],
  options: { input?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const result = spawnSync(command, args, {
    cwd: apiDir,
    env: options.env ?? env,
    input: options.input,
    // pnpm est un script .cmd sous Windows : seul cas où passer par le shell
    shell: command === 'pnpm' && process.platform === 'win32',
    stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    // Message d'erreur de l'outil seulement (jamais les variables)
    console.error(result.stderr || result.stdout);
    fail(`échec de l'étape « ${step} »`);
  }
}

const sql = (step: string, url: string, statement: string) =>
  run(step, 'pnpm', ['exec', 'prisma', 'db', 'execute', '--stdin'], {
    input: statement,
    env: { ...env, DATABASE_URL: url },
  });

// Dossier de sortie à part : `nest start --watch` du développement réécrit dist/ en parallèle
run('client Prisma', 'pnpm', ['exec', 'prisma', 'generate']);
run('construction de l’API', 'pnpm', [
  'exec',
  'tsc',
  '-p',
  'tsconfig.build.json',
  '--outDir',
  OUT_DIR,
]);
// DROP / CREATE DATABASE ne passent pas dans une transaction (prisma db execute en ouvre une)
const admin = new pg.Client({ connectionString: adminDatabase.toString() });
await admin.connect();
try {
  await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${databaseName}"`);
} finally {
  await admin.end();
}
// Base Redis de test vidée : les caches (agences, zones) et compteurs d’une base précédente
// porteraient d’anciens identifiants
const cache = new Redis(redis.toString(), { lazyConnect: true, maxRetriesPerRequest: 1 });
await cache.connect();
await cache.flushdb();
await cache.quit();
run('migrations', 'pnpm', ['exec', 'prisma', 'migrate', 'deploy']);
run('données de référence', 'node', [`${OUT_DIR}/cli/seed.js`]);

const createUser = (email: string, name: string, role: string, scope: string[], mfa: string) =>
  run(
    `compte ${email}`,
    'node',
    [
      `${OUT_DIR}/cli/create-user.js`,
      '--email',
      email,
      '--name',
      name,
      '--role',
      role,
      ...scope,
      '--mfa',
      mfa,
    ],
    { input: `${E2E_PASSWORD}\n` },
  );

createUser('e2e-admin@droppex.test', 'Admin E2E', 'SUPER_ADMIN', ['--scope', 'GLOBAL'], 'off');
// Le seed ne crée plus que l’admin (décision n° 41 révisée) : comptes de rôle propres aux tests
for (const [account, role] of [
  [ACCOUNTS.chefDepot, 'CHEF_DEPOT'],
  [ACCOUNTS.commercial, 'COMMERCIAL'],
  [ACCOUNTS.driver, 'LIVREUR'],
] as const) {
  createUser(
    account.identifier,
    account.name,
    role,
    ['--scope', 'BRANCH', '--branch', 'SOUSSE'],
    'off',
  );
}
for (const viewport of VIEWPORTS) {
  const mfa = mfaAccount(viewport);
  createUser(
    mfa.identifier,
    mfa.name,
    'CHEF_DEPOT',
    ['--scope', 'BRANCH', '--branch', 'SOUSSE'],
    'on',
  );
  const self = selfServiceAccount(viewport);
  createUser(
    self.identifier,
    self.name,
    'CHEF_DEPOT',
    ['--scope', 'BRANCH', '--branch', 'SOUSSE'],
    'off',
  );
  const lock = screenLockAccount(viewport);
  createUser(
    lock.identifier,
    lock.name,
    'CHEF_DEPOT',
    ['--scope', 'BRANCH', '--branch', 'SOUSSE'],
    'off',
  );
}

// Une connexion par test et par taille d'écran depuis la même adresse : limite par IP relevée
// dans la base de test seulement (paramètre identity.login_ip_per_minute, règle d'or n° 7)
sql(
  'paramètres de test',
  database.toString(),
  `INSERT INTO platform.settings (id, key, value) VALUES (gen_random_uuid(), 'identity.login_ip_per_minute', '1000'::jsonb);`,
);

const api = spawn('node', [`${OUT_DIR}/main.api.js`], { cwd: apiDir, env, stdio: 'inherit' });
// Worker des événements et des documents (DAT §9) : outbox jusqu'aux écrans, PDF des bordereaux ;
// mêmes base et Redis de test
const worker = spawn('node', [`${OUT_DIR}/main.worker.js`], {
  cwd: apiDir,
  env: { ...env, WORKER_QUEUES: 'events,documents' },
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    api.kill(signal);
    worker.kill(signal);
  });
// L'un des deux s'arrête : tout s'arrête (le test ne passerait plus)
for (const child of [api, worker])
  child.on('exit', (code) => {
    api.kill();
    worker.kill();
    process.exit(code ?? 0);
  });
