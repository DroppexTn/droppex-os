import { describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { i18nOptions } from './create-i18n';
import { currencyLabel, formatAmount, formatDate, formatDateTime, isoDateInTunis } from './format';
import { APP_LANGUAGES, dir, pickLanguage } from './languages';
import { NAMESPACES, resources } from './resources';

/** Toutes les clés d'un objet de traductions, à plat (`a.b.c`). */
function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function values(value: unknown): unknown[] {
  return typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(values)
    : [value];
}

describe('décision n° 45 : langues', () => {
  it('fr par défaut ; chaque application ne propose que ses langues', () => {
    expect(pickLanguage('portal', 'ar')).toBe('ar');
    expect(pickLanguage('backoffice', 'ar')).toBe('fr');
    expect(pickLanguage('driver', 'en')).toBe('en');
    expect(pickLanguage('driver', null)).toBe('fr');
    expect(pickLanguage('portal', 'de')).toBe('fr');
    expect(APP_LANGUAGES.portal).toEqual(['fr', 'en', 'ar']);
    expect(dir('ar')).toBe('rtl');
    expect(dir('fr')).toBe('ltr');
  });

  it.each(['en', 'ar'] as const)(
    '%s a exactement les mêmes clés que le français, sans valeur vide',
    (lang) => {
      for (const ns of NAMESPACES) {
        expect(keys(resources[lang][ns]).sort(), `${lang}/${ns}`).toEqual(
          keys(resources.fr[ns]).sort(),
        );
        for (const value of values(resources[lang][ns])) expect(String(value).trim()).not.toBe('');
      }
    },
  );

  it('traduit avec repli sur le français', () => {
    const createI18n = (app: 'portal' | 'backoffice', lang: 'fr' | 'ar') => {
      const instance = i18next.createInstance();
      void instance.init(i18nOptions(app, lang));
      return instance;
    };
    const i18n = createI18n('portal', 'ar');
    expect(i18n.t('close')).toBe('إغلاق');
    expect(i18n.t('errors:codes.AUTH_REQUIRED')).toBe('يلزم تسجيل الدخول');
    const fr = createI18n('backoffice', 'fr');
    expect(fr.t('health:dependencyState', { name: 'Redis', state: 'OK' })).toBe('Redis : OK');
  });
});

describe('guide UI/UX §8 : formats', () => {
  it('montants en millimes, 3 décimales, sans nombre à virgule', () => {
    expect(formatAmount(1_420_000, 'fr')).toBe('1 420,000 DT');
    expect(formatAmount(-7_000, 'fr')).toBe('−7,000 DT');
    expect(formatAmount(1_420_000n, 'en')).toBe('1,420.000 TND');
    expect(formatAmount(185_500, 'ar')).toMatch(/^185.500 د\.ت$/);
  });

  it('dates en heure de Tunisie, quel que soit le fuseau de l’appareil', () => {
    const date = new Date('2026-12-08T23:30:00Z'); // 09/12 à 00:30 à Tunis (UTC+1)
    expect(formatDate(date, 'fr')).toBe('09/12/2026');
    expect(formatDateTime(date, 'fr')).toBe('09/12/2026 00:30');
    expect(formatDateTime(date, 'ar')).toMatch(/2026/);
    expect(isoDateInTunis(date)).toBe('2026-12-09');
  });

  it('unité monétaire de chaque langue', () => {
    expect(currencyLabel('fr')).toBe('DT');
    expect(currencyLabel('en')).toBe('TND');
  });
});
