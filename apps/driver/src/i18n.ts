import {
  type AppName,
  i18nOptions,
  DEFAULT_LANGUAGE,
  type Language,
  LANGUAGE_STORAGE_KEY,
  pickLanguage,
} from '@droppex/i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

/** Langues de l'application Livreur : fr (par défaut), en (décision n° 45). */
export const APP_NAME: AppName = 'driver';

/**
 * Toujours en français au premier lancement (jamais la langue du téléphone) ; ensuite la langue choisie
 * par le livreur, mémorisée sur le téléphone. Une fois la connexion en place, elle suivra aussi le
 * profil (`GET /me`, `PATCH /me/locale`).
 */
export const i18n = i18next.createInstance().use(initReactI18next);
void i18n.init(i18nOptions(APP_NAME, DEFAULT_LANGUAGE));

/** Applique la langue mémorisée, s'il y en a une (appelé au démarrage). */
export async function restoreLanguage(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    const language = pickLanguage(APP_NAME, stored);
    if (language !== i18n.language) await i18n.changeLanguage(language);
  } catch {
    // stockage illisible : on reste en français
  }
}

export async function changeLanguage(language: Language): Promise<void> {
  await i18n.changeLanguage(language);
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // stockage indisponible : le choix vaut jusqu'au prochain lancement
  }
}
