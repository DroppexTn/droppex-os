import { describe, expect, it } from 'vitest';
import { evaluatePassword } from './password-policy.js';

const STRICT = { weakAllowed: false, minLength: 12, weakMinLength: 6 };
const WEAK = { ...STRICT, weakAllowed: true };

describe('Décision 60 : mots de passe faibles autorisés sur le compte', () => {
  it('Décision 60 : règle normale, toute violation bloque', () => {
    expect(evaluatePassword('123456', STRICT)).toEqual({
      violations: ['TOO_SHORT', 'TOO_COMMON'],
      warnings: [],
    });
  });

  it('Décision 60 : faibles autorisés, 6 caractères suffisent, le reste avertit', () => {
    expect(evaluatePassword('123456', WEAK)).toEqual({
      violations: [],
      warnings: ['TOO_SHORT', 'TOO_COMMON'],
    });
    expect(
      evaluatePassword('karim2026', { ...WEAK, identifiers: ['karim@droppex.com'] }).warnings,
    ).toContain('CONTAINS_IDENTIFIER');
    expect(evaluatePassword('Une phrase de passe solide 2026', WEAK)).toEqual({
      violations: [],
      warnings: [],
    });
  });

  it('Décision 60 : jamais sous 6 caractères ni au-delà de la longueur maximale', () => {
    expect(evaluatePassword('12345', WEAK)).toEqual({ violations: ['TOO_SHORT'], warnings: [] });
    expect(evaluatePassword('x'.repeat(129), WEAK).violations).toEqual(['TOO_LONG']);
  });
});
