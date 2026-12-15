import { describe, expect, it } from 'vitest';
import { formatRib, isValidRib, normalizeRib } from './rib';

/** RIB valide : 18 chiffres suivis de la clé calculée (mêmes exemples que le serveur) */
function ribWithKey(base: string): string {
  return base + (97n - ((BigInt(base) * 100n) % 97n)).toString().padStart(2, '0');
}

describe('Décision n° 91 : RIB', () => {
  const rib = ribWithKey('080080000123456789');

  it('n° 91 : 20 chiffres et clé juste', () => {
    expect(isValidRib(rib)).toBe(true);
    expect(isValidRib(`${rib.slice(0, 18)}${rib.slice(18) === '00' ? '01' : '00'}`)).toBe(false);
    expect(isValidRib(rib.slice(1))).toBe(false);
    expect(isValidRib(`${rib.slice(0, 19)}A`)).toBe(false);
  });

  it('saisie avec espaces ou tirets ramenée aux chiffres, affichage groupé', () => {
    expect(normalizeRib(`08 008-0000123456789 ${rib.slice(18)}`)).toBe(rib);
    expect(formatRib(rib)).toBe(`08 008 0000123456789 ${rib.slice(18)}`);
    expect(formatRib('123')).toBe('123');
  });
});
