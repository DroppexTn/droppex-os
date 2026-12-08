import { z } from 'zod';

const url = (...protocols: string[]) =>
  z.url({
    protocol: new RegExp(`^(${protocols.join('|')})$`),
    error: `URL ${protocols.join(' ou ')} attendue`,
  });
const required = z.string('obligatoire').min(1, 'obligatoire');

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
  // Fichier de clé du compte de service Firebase (FCM). Absent : notifications désactivées
  GOOGLE_APPLICATION_CREDENTIALS: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().optional(),
  ),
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
