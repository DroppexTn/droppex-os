// Crée le fichier .env (ignoré par git) avec des mots de passe aléatoires. N'écrase jamais un fichier existant.
//   node infra/docker/init-env.mjs            développement  -> infra/docker/.env
//   node infra/docker/init-env.mjs staging    pré-production -> infra/docker/staging/.env
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const secret = () => randomBytes(18).toString('hex');
const postgresPassword = secret();
const redisPassword = secret();
const staging = process.argv[2] === 'staging';

const common = `POSTGRES_USER=droppex
POSTGRES_PASSWORD=${postgresPassword}
POSTGRES_DB=droppex
REDIS_PASSWORD=${redisPassword}
S3_ACCESS_KEY_ID=droppex-${staging ? 'staging' : 'dev'}
S3_SECRET_ACCESS_KEY=${secret()}
S3_BUCKET=droppex-${staging ? 'staging' : 'dev'}
`;

const content = staging
  ? `${common}# Remplacer par les vrais noms de domaine
PORTAL_DOMAIN=portal.preprod.test
BACKOFFICE_DOMAIN=backoffice.preprod.test
API_DOMAIN=api.preprod.test
`
  : `${common}DATABASE_URL=postgresql://droppex:${postgresPassword}@127.0.0.1:5432/droppex
REDIS_URL=redis://:${redisPassword}@127.0.0.1:6379
S3_ENDPOINT=http://127.0.0.1:8333
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
`;

const target = staging ? 'staging/.env' : '.env';
try {
  writeFileSync(fileURLToPath(new URL(target, import.meta.url)), content, { flag: 'wx', mode: 0o600 });
  console.log(`infra/docker/${target} créé`);
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
