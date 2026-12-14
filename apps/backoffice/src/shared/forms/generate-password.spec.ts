import { describe, expect, it } from 'vitest';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from './generate-password';

describe('Mot de passe provisoire généré', () => {
  it('16 caractères, avec minuscule, majuscule, chiffre et symbole, sans caractère ambigu', () => {
    for (let run = 0; run < 200; run++) {
      const password = generatePassword();
      expect(password).toHaveLength(GENERATED_PASSWORD_LENGTH);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/[2-9]/);
      expect(password).toMatch(/[!@#$%&*?\-_+=]/);
      expect(password).not.toMatch(/[01OIl]/);
    }
  });

  it('jamais deux fois le même', () => {
    const passwords = new Set(Array.from({ length: 100 }, () => generatePassword()));
    expect(passwords.size).toBe(100);
  });
});
