import { describe, expect, it } from 'vitest';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from './generate-password.js';

describe('Mot de passe provisoire généré (décision n° 100)', () => {
  it('Décision 100 : 8 caractères, minuscules et chiffres, au moins un de chaque, sans caractère ambigu', () => {
    expect(GENERATED_PASSWORD_LENGTH).toBe(8);
    for (let run = 0; run < 500; run++) {
      const password = generatePassword();
      expect(password).toMatch(/^[a-z2-9]{8}$/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[2-9]/);
      expect(password).not.toMatch(/[l01]/);
    }
  });

  it('Décision 100 : respecte une longueur demandée plus grande (minimum relevé par paramètre)', () => {
    expect(generatePassword(14)).toMatch(/^[a-z2-9]{14}$/);
  });

  it('jamais deux fois le même', () => {
    const passwords = new Set(Array.from({ length: 200 }, () => generatePassword()));
    expect(passwords.size).toBe(200);
  });
});
