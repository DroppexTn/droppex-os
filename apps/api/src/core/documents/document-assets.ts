import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { trusted, type SafeHtml } from './html.js';

/**
 * Ressources des documents PDF, inlinées en `data:` : Chromium n'a besoin d'aucun accès réseau
 * (les requêtes sont toutes coupées, `ChromiumService`). Mêmes polices que les sites
 * (`packages/ui` : Inter, JetBrains Mono, Noto Sans Arabic), lues une fois au premier usage.
 */
const require = createRequire(import.meta.url);

// `src/core/documents` comme `dist/core/documents` : `apps/api/assets` (le Dockerfile copie `assets/`)
const ASSETS_DIR = new URL('../../../assets/', import.meta.url);

const FONTS = [
  { family: 'Inter', file: '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2' },
  {
    family: 'Inter',
    file: '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2',
  },
  {
    family: 'JetBrains Mono',
    file: '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  },
  {
    family: 'Noto Sans Arabic',
    file: '@fontsource-variable/noto-sans-arabic/files/noto-sans-arabic-arabic-wght-normal.woff2',
  },
] as const;

let fontFaces: SafeHtml | null = null;
let logo: string | null = null;

/** Règles `@font-face` des trois familles (graisses variables 100 à 900) */
export function documentFontFaces(): SafeHtml {
  fontFaces ??= trusted(
    FONTS.map(({ family, file }) => {
      const data = readFileSync(require.resolve(file)).toString('base64');
      return `@font-face{font-family:'${family}';font-weight:100 900;font-style:normal;font-display:block;src:url(data:font/woff2;base64,${data}) format('woff2');}`;
    }).join('\n'),
  );
  return fontFaces;
}

/** Logo Droppex (le même que les e-mails), en `data:` */
export function droppexLogoDataUri(): string {
  logo ??= `data:image/png;base64,${readFileSync(new URL('email/droppex-logo.png', ASSETS_DIR)).toString('base64')}`;
  return logo;
}
