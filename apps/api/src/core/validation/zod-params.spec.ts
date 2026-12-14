import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Fichiers .ts de src/, hors fichiers générés et tests. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'generated' ? [] : sources(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('Swagger décrit chaque entrée (règle d’or n° 8)', () => {
  it('corps et paramètres de requête passent par @ZodBody / @ZodQuery, jamais @Body / @Query', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const offenders = sources(root).filter((file) => {
      // Commentaires retirés : la documentation peut citer l'ancienne forme
      const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      return /@(Body|Query)\(/.test(code);
    });
    expect(offenders).toEqual([]);
  });
});
