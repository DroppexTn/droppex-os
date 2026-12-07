// Metro surveille tout le monorepo (fonctionnement par défaut d'Expo avec pnpm).
// On exclut les dossiers que l'application Livreur n'utilise jamais : moins de fichiers à surveiller,
// et pas d'erreur sur les fichiers générés ailleurs (client Prisma de l'API, sites web, infra).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, '../..');

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ignored = ['apps/api', 'apps/portal', 'apps/backoffice', 'infra', 'docs', '.claude', '.agents'].map(
  (folder) => new RegExp(`^${escape(path.join(root, folder) + path.sep)}`),
);

const existing = config.resolver.blockList;
config.resolver.blockList = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), ...ignored];

module.exports = config;
