import arCommon from './locales/ar/common.json';
import arDemo from './locales/ar/demo.json';
import arEmails from './locales/ar/emails.json';
import arErrors from './locales/ar/errors.json';
import arHealth from './locales/ar/health.json';
import enCommon from './locales/en/common.json';
import enDemo from './locales/en/demo.json';
import enEmails from './locales/en/emails.json';
import enErrors from './locales/en/errors.json';
import enHealth from './locales/en/health.json';
import frCommon from './locales/fr/common.json';
import frDemo from './locales/fr/demo.json';
import frEmails from './locales/fr/emails.json';
import frErrors from './locales/fr/errors.json';
import frHealth from './locales/fr/health.json';
import type { Language } from './languages';

/**
 * Traductions, par langue puis par espace de noms. Le français fait foi ; l'anglais et l'arabe sont à
 * relire par Droppex (question n° 46). Les codes métier des cahiers (EXCR, CHQ_AGENCE…) ne se
 * traduisent jamais (DAT §17).
 */
export const resources = {
  fr: { common: frCommon, demo: frDemo, emails: frEmails, errors: frErrors, health: frHealth },
  en: { common: enCommon, demo: enDemo, emails: enEmails, errors: enErrors, health: enHealth },
  ar: { common: arCommon, demo: arDemo, emails: arEmails, errors: arErrors, health: arHealth },
} satisfies Record<Language, Record<string, unknown>>;

export type Namespace = keyof (typeof resources)['fr'];
export const NAMESPACES = Object.keys(resources.fr) as Namespace[];
