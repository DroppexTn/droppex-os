// Metro surveille tout le monorepo (fonctionnement par défaut d'Expo avec pnpm).
// On exclut les dossiers que l'application Livreur n'utilise jamais : moins de fichiers à surveiller,
// et pas d'erreur sur les fichiers générés ailleurs (client Prisma de l'API, sites web, infra, caches).
// OneDrive transforme ces fichiers générés en liens que Metro ne sait pas lire (EINVAL readlink).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, '../..');

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const underRoot = (folder) => new RegExp(`^${escapeRegExp(path.join(root, folder) + path.sep)}`);

const ignored = [
  ...[
    'apps/api',
    'apps/portal',
    'apps/backoffice',
    'apps/driver/dist',
    'infra',
    'docs',
    '.claude',
    '.agents',
  ].map(underRoot),
  // Caches d'outils (Vitest, Vite, Turborepo), où qu'ils soient
  /[\\/]node_modules[\\/]\.(vitest-cache|vite|cache)[\\/]/,
  /[\\/]\.turbo[\\/]/,
];

const existing = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
  ...ignored,
];

module.exports = config;
