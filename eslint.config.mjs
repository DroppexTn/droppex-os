// Configuration ESLint commune au monorepo (DAT §4, §17 ; docs/open-questions.md n° 3).
// Chaque paquet lance `eslint .` ; ESLint remonte jusqu'à ce fichier.
// La mise en forme est confiée à Prettier (eslint-config-prettier coupe les règles en conflit).
//
// typescript-eslint ne lit pas encore TypeScript 7 : il utilise le `typescript` 6.0 installé
// à la racine pour l'outillage, les applications gardent TypeScript 7 pour `tsc`.
import path from 'node:path';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const MODULES_DIR = /[\\/]apps[\\/]api[\\/]src[\\/]modules[\\/]([^\\/]+)[\\/]?(.*)$/;

/**
 * Frontières des modules (DAT §5, §6) : un module de `apps/api/src/modules/<module>/`
 * n'importe d'un autre module que son dossier `public/` (façade et types d'événements).
 */
const moduleBoundaries = {
  meta: {
    type: 'problem',
    docs: { description: "N'importer d'un autre module que son dossier public/ (DAT §6)" },
    messages: {
      forbidden:
        "Le module « {{from}} » importe « {{to}}/{{path}} » : un autre module ne s'importe que par son dossier public/ (DAT §6).",
    },
    schema: [],
  },
  create(context) {
    const from = context.filename.match(MODULES_DIR);
    if (!from) return {};
    const check = (node) => {
      const source = node.source?.value;
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const target = path.resolve(path.dirname(context.filename), source).match(MODULES_DIR);
      if (!target || target[1] === from[1]) return;
      const [firstSegment] = target[2].split(/[\\/]/);
      if (firstSegment === 'public') return;
      context.report({
        node: node.source,
        messageId: 'forbidden',
        data: { from: from[1], to: target[1], path: target[2].replaceAll('\\', '/') },
      });
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

const FEATURES_DIR =
  /[\\/]apps[\\/](?:portal|backoffice)[\\/]src[\\/]features[\\/]([^\\/]+)[\\/]?(.*)$/;

/**
 * Frontières des fonctionnalités des sites (DAT §13) : un dossier de `src/features/<fonctionnalité>/`
 * n'importe jamais l'intérieur d'un autre ; ce qui est commun monte dans `shared/` ou `packages/ui`.
 */
const featureBoundaries = {
  meta: {
    type: 'problem',
    docs: { description: "Ne pas importer l'intérieur d'une autre fonctionnalité (DAT §13)" },
    messages: {
      forbidden:
        'La fonctionnalité « {{from}} » importe « {{to}} » : ce qui est commun va dans shared/ ou packages/ui (DAT §13).',
    },
    schema: [],
  },
  create(context) {
    const from = context.filename.match(FEATURES_DIR);
    if (!from) return {};
    const check = (node) => {
      const source = node.source?.value;
      if (typeof source !== 'string') return;
      let resolved = null;
      if (source.startsWith('.')) resolved = path.resolve(path.dirname(context.filename), source);
      else if (source.startsWith('@/')) {
        // Alias `@/` = dossier `src/` de l'application
        const srcEnd = context.filename.search(/[\\/]src[\\/]features[\\/]/) + 4;
        resolved = path.join(context.filename.slice(0, srcEnd), source.slice(2));
      }
      const target = resolved?.match(FEATURES_DIR);
      if (!target || target[1] === from[1]) return;
      context.report({
        node: node.source,
        messageId: 'forbidden',
        data: { from: from[1], to: target[1] },
      });
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/dist/',
    'apps/api/dist-e2e/',
    'apps/backoffice/dist-e2e/',
    'apps/portal/dist-e2e/',
    'e2e/test-results/',
    'e2e/playwright-report/',
    '**/build/',
    '**/coverage/',
    '**/.turbo/',
    'apps/api/src/generated/',
    'packages/api-client/src/generated/',
    'apps/driver/.expo/',
    'apps/driver/android/',
    'apps/driver/ios/',
    'apps/driver/expo-env.d.ts',
  ]),

  js.configs.recommended,
  tseslint.configs.recommended,

  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },

  // Serveur (NestJS) et scripts Node.
  {
    files: ['apps/api/**/*.ts', '**/*.config.{js,mjs,ts}', 'infra/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/api/**/*.ts'],
    plugins: { droppex: { rules: { 'module-boundaries': moduleBoundaries } } },
    rules: { 'droppex/module-boundaries': 'error' },
  },

  // Fichiers CommonJS (Metro).
  {
    files: ['**/*.cjs', 'apps/driver/metro.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  // React : sites web, bibliothèque UI et application Livreur.
  {
    files: ['apps/{portal,backoffice,driver}/**/*.{ts,tsx}', 'packages/ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest']],
  },
  {
    files: [
      'apps/{portal,backoffice}/src/**/*.{ts,tsx}',
      'packages/ui/src/**/*.{ts,tsx}',
      'packages/api-client/src/**/*.ts',
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['apps/{portal,backoffice}/src/features/**/*.{ts,tsx}'],
    plugins: { droppexWeb: { rules: { 'feature-boundaries': featureBoundaries } } },
    rules: { 'droppexWeb/feature-boundaries': 'error' },
  },
  {
    files: ['apps/{portal,backoffice}/src/**/*.tsx'],
    extends: [reactRefresh.configs.vite],
  },

  prettier,
);
