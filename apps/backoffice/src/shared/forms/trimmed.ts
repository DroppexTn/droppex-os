import { z } from 'zod';

/**
 * Le serveur retire les espaces avant de compter (`z.string().trim().min(2)`) ; le schéma généré
 * par Orval ne le fait pas. Même règle ici : « ␣␣␣ » est refusé sous le champ, sans aller-retour,
 * et la valeur envoyée est déjà nettoyée.
 */
export function trimmed<T extends z.ZodType<string, string>>(schema: T) {
  return z.string().trim().pipe(schema);
}
