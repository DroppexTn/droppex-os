import { describe, expect, it } from 'vitest';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from './generate-password';

describe('Mot de passe provisoire généré', () => {
  it('Décision 100 : 8 caractères, minuscules et chiffres, au moins un de chaque, sans caractère ambigu', () => {
    expect(GENERATED_PASSWORD_LENGTH).toBe(8);
    for (let run = 0; run < 200; run++) {
      const password = generatePassword();
      expect(password).toMatch(/^[a-z2-9]{8}$/);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[2-9]/);
      expect(password).not.toMatch(/[l01]/);
    }
  });

  it('jamais deux fois le même', () => {
    const passwords = new Set(Array.from({ length: 100 }, () => generatePassword()));
    expect(passwords.size).toBe(100);
  });
});
