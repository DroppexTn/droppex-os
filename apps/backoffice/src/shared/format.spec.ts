import { describe, expect, it } from 'vitest';
import { initials } from './format';

describe('Guide UI/UX : initiales de l’avatar', () => {
  it('premier et dernier mot, en ignorant ce qui n’est pas un mot', () => {
    expect(initials('Chef Sousse (dev)')).toBe('CS');
    expect(initials('Super Admin / Direction')).toBe('SD');
    expect(initials('Ali - Ben Salah')).toBe('AS');
  });

  it('un seul mot, lettres accentuées ou arabes', () => {
    expect(initials('émna')).toBe('É');
    expect(initials('سامي بن علي')).toBe('سع');
  });

  it('aucun mot : chaîne vide', () => {
    expect(initials(' / - ')).toBe('');
    expect(initials('(dev)')).toBe('D');
  });
});
