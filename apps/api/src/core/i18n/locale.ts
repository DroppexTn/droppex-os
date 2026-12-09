import { createRequire } from 'node:module';

/**
 * Langues de la plateforme (décision n° 45). Le serveur répond dans la langue demandée par
 * `Accept-Language` (titres d'erreur) ; les codes d'erreur ne changent jamais (DAT §8).
 */
export const LOCALES = ['fr', 'en', 'ar'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';

/**
 * Meilleure langue d'un en-tête `Accept-Language` (« en-US,en;q=0.9,fr;q=0.8 »), parmi fr, en, ar ;
 * français si aucune ne convient.
 */
export function resolveLocale(header: string | string[] | undefined): Locale {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) return DEFAULT_LOCALE;
  const candidates = value
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return {
        lang: tag.trim().toLowerCase().split('-')[0] ?? '',
        q: q ? Number(q.slice(2)) : 1,
        index,
      };
    })
    .filter((c) => c.q > 0 && !Number.isNaN(c.q))
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return (
    (candidates.find((c) => (LOCALES as readonly string[]).includes(c.lang))?.lang as Locale) ??
    DEFAULT_LOCALE
  );
}

interface ErrorCatalog {
  codes: Record<string, string>;
  password: Record<string, string>;
  validation: Record<string, string>;
}

// Une seule source de textes (règle d'or n° 8) : les traductions du paquet partagé @droppex/i18n
const require = createRequire(import.meta.url);
const catalogs: Record<Locale, ErrorCatalog> = {
  fr: require('@droppex/i18n/locales/fr/errors.json') as ErrorCatalog,
  en: require('@droppex/i18n/locales/en/errors.json') as ErrorCatalog,
  ar: require('@droppex/i18n/locales/ar/errors.json') as ErrorCatalog,
};

/** Libellé d'un code d'erreur dans une langue ; `undefined` si le code n'a pas de traduction. */
export function errorTitle(code: string, locale: Locale): string | undefined {
  return catalogs[locale].codes[code] ?? catalogs[DEFAULT_LOCALE].codes[code];
}

/** Libellé d'un code de détail (violation de mot de passe, erreur de validation Zod). */
export function detailMessage(
  kind: 'password' | 'validation',
  code: string,
  locale: Locale,
): string | undefined {
  return catalogs[locale][kind][code] ?? catalogs[DEFAULT_LOCALE][kind][code];
}

/** Codes d'erreur traduits (pour le test de complétude). */
export function translatedCodes(locale: Locale): string[] {
  return Object.keys(catalogs[locale].codes);
}
