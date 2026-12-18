/**
 * Fichiers envoyés à l'API (décisions n° 88 et 89) : contrôle de confort avant l'envoi, le serveur
 * relit le vrai type dans les octets et applique sa propre limite (paramètre
 * `accounts.document_max_bytes`).
 */

/** Types acceptés pour une pièce légale (décision n° 88) */
export const DOCUMENT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** Valeur par défaut du paramètre `accounts.document_max_bytes` : 20 Mo (précisée le 14/12/2026) */
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

/** Types acceptés pour le logo d'une boutique (image seulement, décision n° 104) */
export const LOGO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Valeur par défaut du paramètre `accounts.logo_max_bytes` : 2 Mo */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export type FileProblem = 'TYPE' | 'SIZE' | null;

/** Problème d'un fichier choisi, avant envoi */
export function fileProblem(
  file: { type: string; size: number },
  maxBytes = DOCUMENT_MAX_BYTES,
  allowed: readonly string[] = DOCUMENT_MIME_TYPES,
): FileProblem {
  if (!allowed.includes(file.type)) return 'TYPE';
  if (file.size > maxBytes) return 'SIZE';
  return null;
}

export function isImageMime(mime: string): boolean {
  return mime.startsWith('image/');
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

/** Enregistre un `Blob` sous un nom de fichier (PDF : le navigateur ouvre ou range le fichier) */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Laisser le temps au navigateur de lire le fichier avant de libérer l'adresse
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
