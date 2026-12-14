/**
 * Langues de la plateforme (décision n° 45, docs/open-questions.md) : français par défaut partout,
 * anglais partout, arabe (droite à gauche) sur le portail seulement.
 */
export const LANGUAGES = ['fr', 'en', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'fr';

export type AppName = 'portal' | 'backoffice' | 'driver';

/** Langues proposées par chaque application. */
export const APP_LANGUAGES: Readonly<Record<AppName, readonly Language[]>> = {
  portal: ['fr', 'en', 'ar'],
  backoffice: ['fr', 'en'],
  driver: ['fr', 'en'],
};

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Sens d'écriture : l'arabe s'écrit de droite à gauche. */
export function dir(language: Language): 'ltr' | 'rtl' {
  return language === 'ar' ? 'rtl' : 'ltr';
}

/**
 * Langue à utiliser par une application : celle mémorisée (appareil ou profil) si l'application la
 * propose, sinon le français.
 */
export function pickLanguage(app: AppName, stored?: string | null): Language {
  return isLanguage(stored) && APP_LANGUAGES[app].includes(stored) ? stored : DEFAULT_LANGUAGE;
}

/** Clé de stockage local de la langue choisie (navigateur, téléphone). */
export const LANGUAGE_STORAGE_KEY = 'droppex.language';
