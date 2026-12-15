import type { Language } from './languages';

/** Fuseau de tous les affichages, quel que soit celui de l'appareil (guide UI/UX §8, DAT §9). */
export const TIME_ZONE = 'Africa/Tunis';

/**
 * Locales Intl : formats de Tunisie, chiffres latins partout (références, montants et téléphones
 * restent lisibles et identiques d'une langue à l'autre).
 */
const INTL_LOCALE: Record<Language, string> = {
  fr: 'fr-TN',
  en: 'en-GB',
  ar: 'ar-TN-u-nu-latn',
};

const CURRENCY_LABEL: Record<Language, string> = { fr: 'DT', en: 'TND', ar: 'د.ت' };

/** Unité monétaire affichée à côté d'un montant ou d'un champ de saisie (DT, TND, د.ت) */
export function currencyLabel(language: Language): string {
  return CURRENCY_LABEL[language];
}

/**
 * Montant en millimes (entier, 1 DT = 1 000) → texte à 3 décimales (guide UI/UX §8 : « 1 420,000 DT »).
 * Jamais de calcul en nombre à virgule : la conversion se fait sur l'entier.
 */
export function formatAmount(millimes: number | bigint, language: Language): string {
  const value = BigInt(millimes);
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const dinars = absolute / 1000n;
  const rest = (absolute % 1000n).toString().padStart(3, '0');
  const parts = new Intl.NumberFormat(INTL_LOCALE[language], {
    minimumFractionDigits: 3,
  }).formatToParts(1234.5);
  const group = parts.find((p) => p.type === 'group')?.value ?? ' ';
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? ',';
  const integer = dinars.toString().replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return `${negative ? '−' : ''}${integer}${decimal}${rest} ${CURRENCY_LABEL[language]}`;
}

/** Date seule, heure de Tunisie (« 08/12/2026 » en français). */
export function formatDate(date: Date, language: Language): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[language], {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/** Date et heure, heure de Tunisie (« 08/12/2026 14:05 » en français). */
export function formatDateTime(date: Date, language: Language): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[language], {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(date)
    .replace(',', '');
}

/** Date du jour à Tunis au format ISO (« 2026-12-14 »), quel que soit le fuseau de l'appareil. */
export function isoDateInTunis(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
