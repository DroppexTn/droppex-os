import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cleanContent, IMAGE_MIMES, PDF_MIME, type AcceptedMime } from './file-content.js';

const ALL: AcceptedMime[] = [...IMAGE_MIMES, PDF_MIME];
const MB = 1024 * 1024;

async function jpegWithExif(): Promise<Buffer> {
  return sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Artist: 'Nom Prénom', Copyright: 'GPS' } } })
    .toBuffer();
}

const tinyPdf = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

describe('DAT §11, décision n° 88 : contrôle des fichiers reçus', () => {
  it('image réencodée : métadonnées EXIF retirées, type gardé', async () => {
    const input = await jpegWithExif();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const clean = await cleanContent(input, ALL, 5 * MB);
    expect(clean.mime).toBe('image/jpeg');
    expect((await sharp(clean.buffer).metadata()).exif).toBeUndefined();
    expect(clean.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('PDF accepté tel quel', async () => {
    const clean = await cleanContent(tinyPdf, ALL, 5 * MB);
    expect(clean.mime).toBe(PDF_MIME);
    expect(clean.buffer.equals(tinyPdf)).toBe(true);
  });

  it('faux fichier refusé : le vrai type vient des octets, pas du nom', async () => {
    await expect(cleanContent(Buffer.from('MZ exécutable'), ALL, 5 * MB)).rejects.toMatchObject({
      code: 'FILE_TYPE_NOT_ALLOWED',
      status: 415,
    });
  });

  it('PDF refusé quand l’usage n’accepte que des images', async () => {
    await expect(cleanContent(tinyPdf, IMAGE_MIMES, 5 * MB)).rejects.toMatchObject({
      code: 'FILE_TYPE_NOT_ALLOWED',
    });
  });

  it('image tronquée refusée', async () => {
    const input = await jpegWithExif();
    await expect(cleanContent(input.subarray(0, 40), ALL, 5 * MB)).rejects.toMatchObject({
      code: 'FILE_TYPE_NOT_ALLOWED',
    });
  });

  it('fichier trop lourd refusé (413)', async () => {
    await expect(cleanContent(tinyPdf, ALL, 10)).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
      status: 413,
    });
  });
});
