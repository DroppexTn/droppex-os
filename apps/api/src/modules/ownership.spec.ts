import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * DAT §6 « Contrôle des frontières » : les tables de chaque module (`@@schema("<module>")` dans
 * `prisma/schema/<module>.prisma`) sont exactement celles de son `ownership.json`.
 */
const modulesDir = new URL('./', import.meta.url);
const schemaDir = new URL('../../prisma/schema/', import.meta.url);

function tablesInSchema(schema: string): string[] {
  const tables: string[] = [];
  for (const file of readdirSync(schemaDir)) {
    const content = readFileSync(new URL(file, schemaDir), 'utf8');
    for (const [, body] of content.matchAll(/^model \w+ \{([\s\S]*?)^\}/gm)) {
      const mapped = /@@map\("([^"]+)"\)/.exec(body!)?.[1];
      const owner = /@@schema\("([^"]+)"\)/.exec(body!)?.[1];
      if (owner === schema && mapped) tables.push(mapped);
    }
  }
  return tables.sort();
}

const modules = readdirSync(modulesDir, { withFileTypes: true }).filter((entry) =>
  entry.isDirectory(),
);

describe('ownership.json', () => {
  for (const module of modules) {
    it(`${module.name} : les tables du schéma sont celles déclarées`, () => {
      const ownership = JSON.parse(
        readFileSync(new URL(`${module.name}/ownership.json`, modulesDir), 'utf8'),
      ) as {
        schema: string;
        tables: string[];
      };
      expect(tablesInSchema(ownership.schema)).toEqual([...ownership.tables].sort());
    });
  }
});
