import {
  type AppName,
  i18nOptions,
  dir,
  type Language,
  LANGUAGE_STORAGE_KEY,
  pickLanguage,
} from '@droppex/i18n';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

/** Langues du back-office : fr (par défaut), en (décision n° 45). */
export const APP_NAME: AppName = 'backoffice';

function storedLanguage(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null; // navigation privée, stockage bloqué : langue par défaut
  }
}

/**
 * Instance i18next de l'application (DAT §13). La langue vient du navigateur (choix mémorisé), sinon
 * le français ; après la connexion, elle suit le profil (`GET /me`) et chaque changement est envoyé
 * par `PATCH /me/locale` (`shared/hooks/use-language.ts`).
 */
export const i18n = i18next.createInstance().use(initReactI18next);
void i18n.init(i18nOptions(APP_NAME, pickLanguage(APP_NAME, storedLanguage())));

/** `<html lang dir>` et titre de l'onglet suivent la langue (guide UI/UX §9). */
function applyToDocument(language: string): void {
  const lang = pickLanguage(APP_NAME, language);
  document.documentElement.lang = lang;
  document.documentElement.dir = dir(lang);
  document.title = i18n.t(`appName.${APP_NAME}`);
}

applyToDocument(i18n.language);
i18n.on('languageChanged', (language: string) => {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // stockage indisponible : le choix vaut pour la session
  }
  applyToDocument(language);
});

export function changeLanguage(language: Language): Promise<unknown> {
  return i18n.changeLanguage(language);
}
