import { describe, expect, it } from 'vitest';
import { millimesToInput, parseAmountToMillimes } from './money';

describe('Règle d’or n° 2 : montants en millimes entiers', () => {
  it('lit les dinars avec virgule ou point, 3 décimales au plus', () => {
    expect(parseAmountToMillimes('7')).toBe(7_000);
    expect(parseAmountToMillimes('7,5')).toBe(7_500);
    expect(parseAmountToMillimes('7.500')).toBe(7_500);
    expect(parseAmountToMillimes('0,001')).toBe(1);
    expect(parseAmountToMillimes('1 420,000')).toBe(1_420_000);
    expect(parseAmountToMillimes(' 8, ')).toBe(8_000);
    expect(parseAmountToMillimes('0')).toBe(0);
  });

  it('sans erreur d’arrondi des nombres à virgule', () => {
    expect(parseAmountToMillimes('0,29')).toBe(290);
    expect(parseAmountToMillimes('1,005')).toBe(1_005);
  });

  it('refuse ce qui n’est pas un montant positif à 3 décimales', () => {
    for (const text of ['', '-1', '7,0001', 'abc', '7,5 DT', '1e3', ',5']) {
      expect(parseAmountToMillimes(text)).toBeNull();
    }
  });

  it('remet les millimes dans le champ de saisie', () => {
    expect(millimesToInput(7_500)).toBe('7,500');
    expect(millimesToInput(0)).toBe('0,000');
    expect(millimesToInput(1_420_005)).toBe('1420,005');
    expect(parseAmountToMillimes(millimesToInput(123_456))).toBe(123_456);
  });
});
