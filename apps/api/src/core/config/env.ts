import { z } from 'zod';
import { QUEUES, type QueueName } from '../jobs/queues.js';

const url = (...protocols: string[]) =>
  z.url({
    protocol: new RegExp(`^(${protocols.join('|')})$`),
    error: `URL ${protocols.join(' ou ')} attendue`,
  });
const required = z.string('obligatoire').min(1, 'obligatoire');
/** PEM encodé en base64 sur une ligne (format produit par infra/docker/init-env.mjs). */
const pemBase64 = (label: string) =>
  required
    .transform((value) => Buffer.from(value, 'base64').toString('utf8'))
    .refine(
      (pem) => pem.includes(`-----BEGIN ${label}-----`),
      `PEM ${label} encodé en base64 attendu`,
    );
/** Clé de 32 octets encodée en base64. */
const key32 = required
  .transform((value) => Buffer.from(value, 'base64'))
  .refine((key) => key.length === 32, 'clé de 32 octets encodée en base64 attendue');

const queueNames = Object.values(QUEUES) as QueueName[];
/**
 * Files traitées par un worker (DAT §3, §9), séparées par des virgules : le worker critique et le
 * worker lourd partagent le même code. Absente ou vide : toutes les files (un seul worker en développement).
 */
const workerQueues = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() !== '' ? value : undefined),
  z
    .string()
    .optional()
    .transform((value, ctx): QueueName[] => {
      if (value === undefined) return queueNames;
      const names = [
        ...new Set(
          value
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
        ),
      ];
      // Le message nomme les files possibles, jamais la valeur reçue (comme les autres variables)
      if (names.some((name) => !queueNames.includes(name as QueueName))) {
        ctx.addIssue({
          code: 'custom',
          message: `file inconnue (attendu, séparées par des virgules : ${queueNames.join(', ')})`,
        });
        return z.NEVER;
      }
      return names as QueueName[];
    }),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: url('postgresql', 'postgres'),
  REDIS_URL: url('redis', 'rediss'),
  S3_ENDPOINT: url('http', 'https'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_ACCESS_KEY_ID: required,
  S3_SECRET_ACCESS_KEY: required,
  S3_BUCKET: required,
  // Clés du serveur (DAT §10, §11) : signature EdDSA des jetons d'accès, HMAC, chiffrement des colonnes *_enc
  JWT_PRIVATE_KEY: pemBase64('PRIVATE KEY'),
  JWT_PUBLIC_KEY: pemBase64('PUBLIC KEY'),
  HMAC_KEY: key32,
  DATA_ENCRYPTION_KEY: key32,
  // Fichier de clé du compte de service Firebase (FCM). Absent : notifications désactivées
  GOOGLE_APPLICATION_CREDENTIALS: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional(),
  ),
  // Serveur d'envoi des e-mails (codes de connexion, décision n° 48). Développement : Mailpit (pnpm infra:up)
  SMTP_URL: url('smtp', 'smtps'),
  MAIL_FROM: z.string().min(3).default('Droppex <no-reply@droppex.com>'),
  // Adresse du back-office, pour le lien de connexion des e-mails d'accès (décision n° 61)
  BACKOFFICE_URL: url('http', 'https').default('http://localhost:5174'),
  // Adresse du portail, pour le lien de connexion des e-mails d'accès des marchands (décision n° 70)
  PORTAL_URL: url('http', 'https').default('http://localhost:5173'),
  // Sites web autorisés à appeler l'API (CORS) et à ouvrir une connexion temps réel (liste séparée par des virgules)
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  WORKER_QUEUES: workerQueues,
  // Rendu PDF (DAT §4, worker lourd) : Chromium du système dans l'image Docker ; absent, celui de
  // Playwright (installé pour e2e/). Sans espaces de noms utilisateur (conteneur), pas de bac à sable
  CHROMIUM_PATH: z.preprocess((value) => (value === '' ? undefined : value), z.string().optional()),
  CHROMIUM_NO_SANDBOX: z
    .enum(['true', 'false', ''])
    .default('false')
    .transform((value) => value === 'true'),
});

export type Env = z.infer<typeof envSchema>;

/** Valide les variables d'environnement. Le message d'erreur nomme les variables, jamais leurs valeurs. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `- ${issue.path.join('.')} : ${issue.message}`,
  );
  throw new Error(`Variables d'environnement invalides :\n${problems.join('\n')}`);
}
