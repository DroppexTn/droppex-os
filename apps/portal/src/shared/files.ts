/**
 * Fichiers envoyés à l'API (décision n° 89) : contrôle de confort avant l'envoi, le serveur relit
 * le vrai type dans les octets et applique sa propre limite (paramètre `accounts.logo_max_bytes`).
 * Recopié du back-office (`shared/files.ts`), réduit aux logos des boutiques.
 */

/** Types acceptés pour le logo d'une boutique (image seulement, décision n° 104) */
export const LOGO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Valeur par défaut du paramètre `accounts.logo_max_bytes` : 2 Mo */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export type FileProblem = 'TYPE' | 'SIZE' | null;

/** Problème d'un fichier choisi, avant envoi */
export function fileProblem(
  file: { type: string; size: number },
  maxBytes: number,
  allowed: readonly string[],
): FileProblem {
  if (!allowed.includes(file.type)) return 'TYPE';
  if (file.size > maxBytes) return 'SIZE';
  return null;
}

/** Taille lisible dans la langue de l'écran (« 1,2 Mo », « 1.2 MB »), arrondie à une décimale */
export function formatBytes(bytes: number, language: string): string {
  const mega = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: mega ? 'megabyte' : 'kilobyte',
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(mega ? bytes / (1024 * 1024) : Math.max(bytes / 1024, 0.1));
}
