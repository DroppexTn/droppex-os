import { describe, expect, it } from 'vitest';
import { DOCUMENT_MAX_BYTES, fileProblem, formatBytes } from './files';

describe('Décision n° 88 : contrôle d’une pièce légale avant envoi', () => {
  it('accepte JPEG, PNG, WebP et PDF jusqu’à 20 Mo', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(fileProblem({ type, size: DOCUMENT_MAX_BYTES })).toBeNull();
    }
  });

  it('refuse un autre type, puis un fichier trop lourd', () => {
    expect(fileProblem({ type: 'image/gif', size: 10 })).toBe('TYPE');
    expect(fileProblem({ type: '', size: 10 })).toBe('TYPE');
    expect(fileProblem({ type: 'image/png', size: DOCUMENT_MAX_BYTES + 1 })).toBe('SIZE');
  });

  it('taille lisible dans la langue de l’écran', () => {
    expect(formatBytes(1536, 'en')).toBe('1.5 kB');
    expect(formatBytes(5 * 1024 * 1024, 'en')).toBe('5 MB');
  });
});
