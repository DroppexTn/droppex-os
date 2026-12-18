import { describe, expect, it } from 'vitest';
import { localPhoneDigits, loginIdentifier } from './phone';

describe('Décision n° 50 : téléphone tunisien collé dans le formulaire', () => {
  it('retire séparateurs et indicatif', () => {
    expect(localPhoneDigits('98 450 123')).toBe('98450123');
    expect(localPhoneDigits('98.450.123')).toBe('98450123');
    expect(localPhoneDigits('+216 98 450 123')).toBe('98450123');
    expect(localPhoneDigits('00216-98-450-123')).toBe('98450123');
    expect(localPhoneDigits('21698450123')).toBe('98450123');
  });

  it('ne garde que des chiffres, 8 au plus', () => {
    expect(localPhoneDigits('98a450123')).toBe('98450123');
    expect(localPhoneDigits('984501239999')).toBe('98450123');
  });

  it('laisse un numéro incomplet à la validation', () => {
    expect(localPhoneDigits('9845')).toBe('9845');
    expect(localPhoneDigits('216')).toBe('216');
  });
});

describe('Message d’accès : identifiant de connexion', () => {
  it('l’e-mail s’il existe, sinon le téléphone en 8 chiffres sans indicatif ni espace', () => {
    expect(loginIdentifier('karim@droppex.com', '+21653877262')).toBe('karim@droppex.com');
    expect(loginIdentifier(null, '+21653877262')).toBe('53877262');
    expect(loginIdentifier(undefined, '+216 53 877 262')).toBe('53877262');
    expect(loginIdentifier('', '+21653877262')).toBe('53877262');
  });
});
