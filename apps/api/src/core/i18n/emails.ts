import { createRequire } from 'node:module';
import { DEFAULT_LOCALE, type Locale } from './locale.js';

// Textes des e-mails : une seule source, le paquet partagé @droppex/i18n (`emails.json`)
type EmailCatalog = Record<string, Record<string, string>>;
const require = createRequire(import.meta.url);
const catalogs: Record<Locale, EmailCatalog> = {
  fr: require('@droppex/i18n/locales/fr/emails.json') as EmailCatalog,
  en: require('@droppex/i18n/locales/en/emails.json') as EmailCatalog,
  ar: require('@droppex/i18n/locales/ar/emails.json') as EmailCatalog,
};

/**
 * Textes d'un modèle d'e-mail dans une langue (repli sur le français), valeurs `{{nom}}` remplacées.
 * Les valeurs ne sont pas échappées : passer par `escapeHtml` pour la version HTML.
 */
export function emailTexts(
  template: string,
  locale: Locale,
  values: Record<string, string | number>,
): Record<string, string> {
  const base = catalogs[DEFAULT_LOCALE][template];
  if (!base) throw new Error(`Modèle d'e-mail inconnu : ${template}`);
  const texts = { ...base, ...catalogs[locale][template] };
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]) => [
      key,
      text.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
        name in values ? String(values[name]) : match,
      ),
    ]),
  );
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
