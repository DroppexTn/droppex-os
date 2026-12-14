import { describe, expect, it } from 'vitest';
import { EMPTY_SCOPE, type ScopeContext } from '../../../core/scope/scope.js';
import {
  canDisableMfa,
  canManageUser,
  driverScopeValid,
  grantsBeyond,
  scopesWithin,
} from './access-guards.js';

const branchActor: ScopeContext = { ...EMPTY_SCOPE, branchIds: ['b1', 'b2'] };
const globalActor: ScopeContext = { ...EMPTY_SCOPE, global: true };

describe('DAT §10, décision n° 50 : pas au-delà de ses propres droits', () => {
  const actor = { 'ops.dock': 'WRITE', access: 'APPROVE' } as const;

  it('un niveau égal ou inférieur est permis', () => {
    expect(grantsBeyond(actor, { 'ops.dock': 'WRITE', access: 'READ' })).toEqual([]);
  });

  it('un niveau supérieur ou une fonction que l’auteur n’a pas est refusé', () => {
    expect(grantsBeyond(actor, { 'ops.dock': 'APPROVE', finance: 'READ' })).toEqual([
      'finance',
      'ops.dock',
    ]);
  });

  it('HIDDEN ne donne rien : toujours permis', () => {
    expect(grantsBeyond(actor, { finance: 'HIDDEN' })).toEqual([]);
  });
});

describe('DAT §10, décision n° 50 : périmètres attribués et comptes gérés', () => {
  it('un auteur global donne tout périmètre et gère tout compte', () => {
    expect(scopesWithin(globalActor, [{ scopeType: 'GLOBAL', scopeId: null }])).toBe(true);
    expect(canManageUser(globalActor, [])).toBe(true);
  });

  it('un auteur d’agence ne donne ni GLOBAL ni une autre agence', () => {
    expect(scopesWithin(branchActor, [{ scopeType: 'BRANCH', scopeId: 'b1' }])).toBe(true);
    expect(scopesWithin(branchActor, [{ scopeType: 'GLOBAL', scopeId: null }])).toBe(false);
    expect(scopesWithin(branchActor, [{ scopeType: 'BRANCH', scopeId: 'b3' }])).toBe(false);
  });

  it('un auteur d’agence ne gère que les comptes rattachés seulement à ses agences', () => {
    expect(canManageUser(branchActor, [{ scopeType: 'BRANCH', scopeId: 'b2' }])).toBe(true);
    expect(
      canManageUser(branchActor, [
        { scopeType: 'BRANCH', scopeId: 'b1' },
        { scopeType: 'BRANCH', scopeId: 'b3' },
      ]),
    ).toBe(false);
    expect(canManageUser(branchActor, [{ scopeType: 'GLOBAL', scopeId: null }])).toBe(false);
    expect(canManageUser(branchActor, [])).toBe(false);
  });
});

describe('décision n° 58 : un livreur est rattaché à une seule agence', () => {
  it('une agence : permis ; global, plusieurs agences ou aucune : refusé', () => {
    expect(driverScopeValid([{ scopeType: 'BRANCH', scopeId: 'b1' }])).toBe(true);
    expect(driverScopeValid([{ scopeType: 'GLOBAL', scopeId: null }])).toBe(false);
    expect(
      driverScopeValid([
        { scopeType: 'BRANCH', scopeId: 'b1' },
        { scopeType: 'BRANCH', scopeId: 'b2' },
      ]),
    ).toBe(false);
    expect(driverScopeValid([])).toBe(false);
  });
});

describe('décision n° 50 : désactiver la double authentification demande Validation', () => {
  it.each([
    [{ access: 'APPROVE' } as const, true],
    [{ access: 'WRITE' } as const, false],
    [{}, false],
  ])('%o → %s', (permissions, expected) => {
    expect(canDisableMfa(permissions)).toBe(expected);
  });
});
