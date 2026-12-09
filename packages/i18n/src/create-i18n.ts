import { type AppName, APP_LANGUAGES, DEFAULT_LANGUAGE, type Language } from './languages';
import { NAMESPACES, resources } from './resources';

/** Options d'initialisation i18next (sous-ensemble utilisé, sans dépendre d'une version d'i18next). */
export interface I18nOptions {
  lng: Language;
  fallbackLng: Language;
  supportedLngs: Language[];
  resources: Partial<typeof resources>;
  ns: string[];
  defaultNS: string;
  interpolation: { escapeValue: boolean };
  returnNull: boolean;
  initAsync: boolean;
}

/**
 * Options i18next d'une application (DAT §13) : seulement ses langues, repli sur le français, pluriels
 * propres à chaque langue (6 formes en arabe, jamais `+ "s"`). Chaque application crée l'instance avec
 * son propre i18next (une seule copie dans chaque application) :
 *
 *   i18next.createInstance().use(initReactI18next).init(i18nOptions('portal', 'fr'))
 */
export function i18nOptions(app: AppName, language: Language): I18nOptions {
  const languages = [...APP_LANGUAGES[app]];
  return {
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: languages,
    resources: Object.fromEntries(languages.map((lang) => [lang, resources[lang]])),
    ns: [...NAMESPACES],
    defaultNS: 'common',
    // React échappe déjà le texte
    interpolation: { escapeValue: false },
    returnNull: false,
    // Ressources embarquées : prêtes au premier rendu
    initAsync: false,
  };
}
