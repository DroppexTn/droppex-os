import { describe, expect, it } from 'vitest';
import { exceedsOwnRights, scopeValueOf, toScopes } from './access-rules';

describe('Décision n° 50 garde-fou 1 : jamais au-delà de ses propres droits', () => {
  it('un rôle plus fort que soi est signalé', () => {
    const mine = { access: 'APPROVE', 'ops.circuits': 'READ' } as const;
    expect(exceedsOwnRights({ 'ops.circuits': 'WRITE' }, mine)).toBe(true);
    expect(exceedsOwnRights({ 'geo.referential': 'READ' }, mine)).toBe(true);
    expect(exceedsOwnRights({ 'ops.circuits': 'READ', access: 'WRITE' }, mine)).toBe(false);
    expect(exceedsOwnRights({ 'ops.dock': 'HIDDEN' }, mine)).toBe(false);
  });
});

describe('DAT §10 : périmètre d’un compte', () => {
  it('global, agences ou soi-même, aller-retour avec la forme de l’API', () => {
    expect(scopeValueOf([{ scopeType: 'GLOBAL', scopeId: null }])).toEqual({
      mode: 'GLOBAL',
      branchIds: [],
    });
    const branches = [
      { scopeType: 'BRANCH', scopeId: 'a' },
      { scopeType: 'BRANCH', scopeId: 'b' },
    ] as const;
    expect(scopeValueOf([...branches])).toEqual({ mode: 'BRANCH', branchIds: ['a', 'b'] });
    expect(toScopes({ mode: 'BRANCH', branchIds: ['a', 'b'] })).toEqual(branches);
    expect(toScopes({ mode: 'SELF', branchIds: [] })).toEqual([{ scopeType: 'SELF' }]);
  });
});
