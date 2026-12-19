import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Décision n° 67 : toute suppression d'un objet métier est douce (colonne `deleted_at`, filtrée dans
 * les lectures). Seules les lignes de liaison remplacées en bloc par une action (l'audit garde l'avant
 * et l'après) peuvent être effacées.
 */
const REPLACED_LINK_MODELS = new Set([
  'userRole',
  'userScope',
  'rolePermission',
  'circuitOpenDay',
  // Sous-étiquettes S…-n/N d'un brouillon EXCR, dérivées du nombre de cartons et remplacées en bloc
  'carton',
]);
/** Lignes techniques, pas des objets métier : clés anti-doublon libérées ou purgées (DAT §12). */
const TECHNICAL_MODELS = new Set(['idempotencyKey']);

const srcDir = new URL('../', import.meta.url);

function sourceFiles(dir: URL): URL[] {
  const files: URL[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name !== 'generated') files.push(...sourceFiles(new URL(`${entry.name}/`, dir)));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      files.push(new URL(entry.name, dir));
    }
  }
  return files;
}

function violations(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles(srcDir)) {
    const content = readFileSync(file, 'utf8');
    const where = file.pathname.slice(srcDir.pathname.length);
    for (const [, model, method] of content.matchAll(
      /\b(?:db|tx|prisma)\.(\w+)\.(delete|deleteMany)\(/g,
    )) {
      if (!REPLACED_LINK_MODELS.has(model!) && !TECHNICAL_MODELS.has(model!))
        found.push(`${where} : ${model}.${method}`);
    }
    if (/\bDELETE\s+FROM\b/i.test(content)) found.push(`${where} : DELETE FROM`);
  }
  return found;
}

describe('Décision n° 67 : suppression douce', () => {
  it('aucun objet métier n’est effacé de la base (hors lignes de liaison remplacées)', () => {
    expect(violations()).toEqual([]);
  });
});
