import { describe, expect, it } from 'vitest';
import { localPhoneDigits } from './phone';

describe('Décision n° 50 : téléphone tunisien collé dans le formulaire', () => {
  it('retire séparateurs et indicatif', () => {
    expect(localPhoneDigits('98 450 123')).toBe('98450123');
    expect(localPhoneDigits('98.450.123')).toBe('98450123');
    expect(localPhoneDigits('+216 98 450 123')).toBe('98450123');
    expect(localPhoneDigits('00216-98-450-123')).toBe('98450123');
    expect(localPhoneDigits('21698450123')).toBe('98450123');
  });

  it('laisse le reste à la validation', () => {
    expect(localPhoneDigits('9845')).toBe('9845');
    expect(localPhoneDigits('98a450123')).toBe('98a450123');
    expect(localPhoneDigits('216')).toBe('216');
  });
});
