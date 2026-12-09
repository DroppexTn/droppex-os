import { describe, expect, it } from 'vitest';
import { grantedCount, permissionDiff } from './role-diff';

describe('Décision n° 50 : matrice des droits d’un rôle', () => {
  it('seules les fonctions modifiées sont envoyées', () => {
    const initial = { access: 'READ', 'ops.circuits': 'WRITE' } as const;
    const draft = { access: 'READ', 'ops.circuits': 'APPROVE', 'geo.referential': 'READ' } as const;
    expect(permissionDiff(initial, draft)).toEqual({
      'ops.circuits': 'APPROVE',
      'geo.referential': 'READ',
    });
  });

  it('revenir au niveau de départ n’est pas une modification (absent = Masqué)', () => {
    expect(permissionDiff({ access: 'READ' }, { access: 'READ', 'ops.dock': 'HIDDEN' })).toEqual(
      {},
    );
  });

  it('retirer un droit envoie Masqué', () => {
    expect(permissionDiff({ access: 'READ' }, { access: 'HIDDEN' })).toEqual({ access: 'HIDDEN' });
  });

  it('compte les droits accordés, sans les fonctions masquées', () => {
    expect(grantedCount({ access: 'READ', 'ops.dock': 'HIDDEN', 'ops.circuits': 'APPROVE' })).toBe(
      2,
    );
  });
});
