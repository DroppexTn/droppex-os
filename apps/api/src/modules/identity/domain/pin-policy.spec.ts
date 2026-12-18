import { describe, expect, it } from 'vitest';
import { isValidPinFormat } from './pin-policy.js';

describe('PIN personnel (décision n° 101)', () => {
  it('Décision 101 : exactement 4 chiffres', () => {
    expect(isValidPinFormat('4827')).toBe(true);
    expect(isValidPinFormat('482')).toBe(false);
    expect(isValidPinFormat('48270')).toBe(false);
    expect(isValidPinFormat('48a7')).toBe(false);
    expect(isValidPinFormat(' 482')).toBe(false);
  });

  it('Décision 101 : tout PIN de 4 chiffres est accepté, même simple', () => {
    for (const pin of ['0000', '1234', '9876', '4827', '1111']) {
      expect(isValidPinFormat(pin)).toBe(true);
    }
  });
});
