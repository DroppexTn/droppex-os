import { describe, expect, it } from 'vitest';
import { PARCEL_REF_PATTERN, cartonRef, exchangeRefFor, generateParcelRef } from './parcel-ref.js';

describe('DS-01 §2 et DS-04 §2.1 : références des colis', () => {
  it('DS-01 §2 : une référence fait S + 10 chiffres', () => {
    const ref = generateParcelRef();
    expect(ref).toMatch(/^S\d{10}$/);
    expect(PARCEL_REF_PATTERN.test(ref)).toBe(true);
  });

  it('deux tirages ne se suivent pas (références non devinables)', () => {
    const refs = new Set(Array.from({ length: 50 }, () => generateParcelRef()));
    expect(refs.size).toBeGreaterThan(1);
  });

  it('DS-04 §2.1 : la référence d’échange reprend les 10 chiffres du colis aller (E…)', () => {
    expect(exchangeRefFor('S4568765437')).toBe('E4568765437');
  });

  it('DS-04 §2.1 : les sous-étiquettes multi-cartons portent S…-n/N', () => {
    expect(cartonRef('S4568765437', 1, 3)).toBe('S4568765437-1/3');
    expect(cartonRef('S4568765437', 3, 3)).toBe('S4568765437-3/3');
  });

  it('DS-01 §2 : un envoi d’un seul carton porte la référence S… telle quelle, sans sous-étiquette', () => {
    expect(cartonRef('S4568765437', 1, 1)).toBe('S4568765437');
  });
});
