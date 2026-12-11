import { z } from 'zod';

/** Jours ISO : 1 = lundi … 7 = dimanche (`circuit_open_days`, DS-08 §5.1) */
export const ISO_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Nom d'un jour ISO dans la langue de l'écran (Intl, aucun texte à traduire) */
export function weekdayName(
  day: number,
  language: string,
  style: 'narrow' | 'short' | 'long',
): string {
  // 1er janvier 2024 : un lundi
  return new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, 0, day)),
  );
}

/**
 * Champ de coordonnée saisi en texte : vide = aucune valeur, virgule décimale acceptée, bornes du
 * schéma du serveur (`schema`, client généré).
 */
export function coordinateInput(schema: z.ZodType) {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === '') return null;
      const number = Number(value.replace(',', '.'));
      const parsed = schema.safeParse(number);
      if (!parsed.success) {
        for (const issue of parsed.error.issues)
          ctx.addIssue({ code: 'custom', message: issue.message });
        return z.NEVER;
      }
      return number;
    });
}

export function coordinateText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** Codes lisibles : majuscules sans espace (`READABLE_CODE`, `SOU-01`) */
export function upperCode(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '_');
}

/**
 * Passages réguliers lus comme « N passages toutes les W semaines » (décision n° 64) : la plus
 * petite période de 1 à 4 semaines qui donne un nombre entier de passages ; null sinon.
 */
export function weeklyRounds(perWeek: number): { passes: number; weeks: number } | null {
  for (const weeks of [1, 2, 3, 4]) {
    const passes = Math.round(perWeek * weeks);
    if (passes >= 1 && Math.abs(perWeek * weeks - passes) < 0.02) return { passes, weeks };
  }
  return null;
}
