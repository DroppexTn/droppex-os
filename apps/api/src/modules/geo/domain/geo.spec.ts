import { describe, expect, it } from 'vitest';
import { READABLE_CODE, toCode } from './geo.js';

describe('décision n° 44 : codes en nom complet, MAJUSCULES et tiret bas', () => {
  it.each([
    ['Tunis', 'TUNIS'],
    ['Ben Arous', 'BEN_AROUS'],
    ['Le Kef', 'LE_KEF'],
    ['Béja', 'BEJA'],
    ['Médenine', 'MEDENINE'],
    ['Gabès', 'GABES'],
    ['Kébili', 'KEBILI'],
    ['Sidi Bouzid', 'SIDI_BOUZID'],
    ['  Sidi  Bouzid ', 'SIDI_BOUZID'],
    ["M'saken - Centre", 'M_SAKEN_CENTRE'],
  ])('« %s » → %s', (name, code) => {
    expect(toCode(name)).toBe(code);
    expect(code).toMatch(READABLE_CODE);
  });
});
