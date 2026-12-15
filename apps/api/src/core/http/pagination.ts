import { z } from 'zod';

// Pagination numérotée des listes (décision n° 96, écart au DAT §7 et §8 qui prévoyaient un
// curseur) : `?page=&pageSize=` en entrée, `{ items, page, pageSize, total }` en sortie.

/** Tailles de page proposées par les écrans ; toute autre valeur est refusée (400) */
export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

/** Champs à étaler dans le `z.strictObject` des paramètres d'une liste */
export const PageQueryShape = {
  /** Numéro de page, à partir de 1 */
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  /** Lignes par page : 10, 25, 50 ou 100 */
  pageSize: z.coerce
    .number()
    .int()
    .min(PAGE_SIZES[0])
    .max(PAGE_SIZES[PAGE_SIZES.length - 1]!)
    .refine((value) => (PAGE_SIZES as readonly number[]).includes(value), {
      message: `pageSize: ${PAGE_SIZES.join(', ')}`,
    })
    .default(DEFAULT_PAGE_SIZE),
};

export interface PageQuery {
  page: number;
  pageSize: number;
}

/** Réponse d'une liste paginée ; une page au-delà de la dernière renvoie `items: []` */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    /** Nombre total de lignes qui répondent aux filtres */
    total: z.number().int(),
  });
}

/** Lignes à sauter et à lire pour Prisma */
export function toSkipTake({ page, pageSize }: PageQuery): { skip: number; take: number } {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
