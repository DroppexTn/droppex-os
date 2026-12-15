import { createHash } from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { FileErrors } from './file-errors.js';

/** Types acceptés selon le DAT §11 ; chaque usage choisit les siens. */
export const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PDF_MIME = 'application/pdf';
export type AcceptedMime = (typeof IMAGE_MIMES)[number] | typeof PDF_MIME;

/** Au-delà, une image est refusée avant décodage (images piégées, « bombes » de décompression) */
const MAX_INPUT_PIXELS = 40_000_000;

const FORMAT: Record<(typeof IMAGE_MIMES)[number], 'jpeg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface CleanContent {
  buffer: Buffer;
  mime: AcceptedMime;
  sha256: string;
}

/**
 * Contrôle d'un fichier reçu (DAT §11) : vrai type lu dans les octets (jamais l'extension ni
 * l'en-tête annoncés) ; image réencodée dans son format (orientation appliquée, métadonnées EXIF,
 * GPS et ICC retirées) ; PDF gardé tel quel. Taille contrôlée avant et après.
 */
export async function cleanContent(
  input: Buffer,
  allowed: readonly AcceptedMime[],
  maxBytes: number,
): Promise<CleanContent> {
  if (input.length === 0) throw FileErrors.typeNotAllowed();
  if (input.length > maxBytes) throw FileErrors.tooLarge(maxBytes);
  const detected = (await fileTypeFromBuffer(input))?.mime as AcceptedMime | undefined;
  if (!detected || !allowed.includes(detected)) throw FileErrors.typeNotAllowed();
  let buffer = input;
  if (detected !== PDF_MIME) {
    buffer = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
      .rotate()
      .toFormat(FORMAT[detected])
      .toBuffer()
      .catch(() => {
        throw FileErrors.typeNotAllowed();
      });
    if (buffer.length > maxBytes) throw FileErrors.tooLarge(maxBytes);
  }
  return { buffer, mime: detected, sha256: createHash('sha256').update(buffer).digest('hex') };
}
