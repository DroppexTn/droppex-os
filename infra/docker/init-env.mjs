// Crée le fichier .env (ignoré par git) avec des mots de passe et des clés aléatoires.
// Fichier existant : n'ajoute que les variables manquantes, sans jamais modifier une valeur présente.
//   node infra/docker/init-env.mjs            développement  -> infra/docker/.env
//   node infra/docker/init-env.mjs staging    pré-production -> infra/docker/staging/.env
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const secret = () => randomBytes(18).toString('hex');
const key32 = () => randomBytes(32).toString('base64');
const staging = process.argv[2] === 'staging';
const target = staging ? 'staging/.env' : '.env';
const file = fileURLToPath(new URL(target, import.meta.url));

/** Clés du serveur (DAT §10, §11) : signature des jetons, HMAC, chiffrement des données sensibles. */
function serverKeys() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = (k, type) => Buffer.from(k.export({ type, format: 'pem' })).toString('base64');
  return {
    // PEM encodé en base64 (une seule ligne)
    JWT_PRIVATE_KEY: pem(privateKey, 'pkcs8'),
    JWT_PUBLIC_KEY: pem(publicKey, 'spki'),
    // Clé HMAC distincte de la clé de chiffrement (DAT §7, §11)
    HMAC_KEY: key32(),
    DATA_ENCRYPTION_KEY: key32(),
  };
}

function wanted() {
  const postgresPassword = secret();
  const redisPassword = secret();
  const values = {
    POSTGRES_USER: 'droppex',
    POSTGRES_PASSWORD: postgresPassword,
    POSTGRES_DB: 'droppex',
    REDIS_PASSWORD: redisPassword,
    S3_ACCESS_KEY_ID: `droppex-${staging ? 'staging' : 'dev'}`,
    S3_SECRET_ACCESS_KEY: secret(),
    S3_BUCKET: `droppex-${staging ? 'staging' : 'dev'}`,
    ...(staging
      ? {
          // Remplacer par les vrais noms de domaine
          PORTAL_DOMAIN: 'portal.preprod.test',
          BACKOFFICE_DOMAIN: 'backoffice.preprod.test',
          API_DOMAIN: 'api.preprod.test',
        }
      : {
          DATABASE_URL: `postgresql://droppex:${postgresPassword}@127.0.0.1:5432/droppex`,
          REDIS_URL: `redis://:${redisPassword}@127.0.0.1:6379`,
          S3_ENDPOINT: 'http://127.0.0.1:8333',
          // Faux serveur e-mail Mailpit (boîte sur http://localhost:8025) : codes de connexion, décision n° 48
          SMTP_URL: 'smtp://127.0.0.1:1025',
        }),
    ...serverKeys(),
  };
  return values;
}

const values = wanted();
if (!existsSync(file)) {
  const content = Object.entries(values)
    .map(([name, value]) => `${name}=${value}`)
    .join('\n');
  writeFileSync(file, `${content}\n`, { flag: 'wx', mode: 0o600 });
  console.log(`infra/docker/${target} créé`);
} else {
  // Ajoute seulement les variables absentes (les mots de passe existants restent liés aux volumes)
  const present = new Set(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.split('=')[0].trim())
      .filter(Boolean),
  );
  const missing = Object.entries(values).filter(
    ([name]) =>
      !present.has(name) &&
      !['DATABASE_URL', 'POSTGRES_PASSWORD', 'REDIS_PASSWORD', 'REDIS_URL'].includes(name),
  );
  if (missing.length > 0) {
    const content = readFileSync(file, 'utf8');
    const prefix = content.endsWith('\n') || content === '' ? '' : '\n';
    appendFileSync(
      file,
      prefix + missing.map(([name, value]) => `${name}=${value}`).join('\n') + '\n',
    );
    console.log(`infra/docker/${target} : ajouté ${missing.map(([name]) => name).join(', ')}`);
  }
}
