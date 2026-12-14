import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { errorTitle, LOCALES, resolveLocale, translatedCodes } from './locale.js';

describe('décision n° 45 : langue de la réponse', () => {
  it.each([
    [undefined, 'fr'],
    ['', 'fr'],
    ['en', 'en'],
    ['ar-TN', 'ar'],
    ['en-US,en;q=0.9,fr;q=0.8', 'en'],
    ['de-DE,de;q=0.9,ar;q=0.5,en;q=0.3', 'ar'],
    ['de, it', 'fr'],
    ['fr;q=0, en;q=0.1', 'en'],
  ])('Accept-Language « %s » → %s', (header, expected) => {
    expect(resolveLocale(header)).toBe(expected);
  });

  it('traduit un code dans chaque langue, le code restant le même', () => {
    expect(errorTitle('AUTH_REQUIRED', 'fr')).toBe('Authentification requise');
    expect(errorTitle('AUTH_REQUIRED', 'en')).toBe('Authentication required');
    expect(errorTitle('AUTH_REQUIRED', 'ar')).toBe('يلزم تسجيل الدخول');
    expect(errorTitle('INCONNU', 'en')).toBeUndefined();
  });
});

/** Tous les fichiers .ts de src/, hors fichiers générés et tests. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'generated' ? [] : sources(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('chaque code d’erreur du serveur a sa traduction', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const used = new Set<string>();
  for (const file of sources(root)) {
    const text = readFileSync(file, 'utf8');
    for (const [, code] of text.matchAll(/new DomainError\(\s*'([A-Z_]+)'/g)) used.add(code!);
    for (const [, code] of text.matchAll(/DomainError\(\s*\n?\s*'([A-Z_]+)'/g)) used.add(code!);
    // Codes tirés du statut HTTP (problem-details.filter.ts)
    for (const [, code] of text.matchAll(/\d{3}: '([A-Z_]+)'/g)) used.add(code!);
    if (file.endsWith('problem-details.filter.ts')) used.add('INTERNAL_ERROR');
  }

  it('au moins les codes connus sont trouvés', () => {
    expect([...used]).toEqual(
      expect.arrayContaining(['AUTH_REQUIRED', 'NOT_FOUND', 'CIRCUIT_CODE_TAKEN']),
    );
  });

  it.each(LOCALES)('%s : aucun code sans traduction', (locale) => {
    const translated = new Set(translatedCodes(locale));
    expect([...used].filter((code) => !translated.has(code)).sort()).toEqual([]);
  });
});
