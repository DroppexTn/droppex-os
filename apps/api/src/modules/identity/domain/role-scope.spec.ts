import { describe, expect, it } from 'vitest';
import { requiredScopeKind, scopeMatchesKind } from './role-scope.js';

const global = [{ scopeType: 'GLOBAL' as const, scopeId: null }];
const oneBranch = [{ scopeType: 'BRANCH' as const, scopeId: 'b1' }];
const twoBranches = [...oneBranch, { scopeType: 'BRANCH' as const, scopeId: 'b2' }];

describe('Décision n° 59 : périmètre exigé par les rôles', () => {
  it('le plus large des rôles s’applique', () => {
    expect(requiredScopeKind([{ scopeKind: 'SINGLE_BRANCH' }, { scopeKind: 'GLOBAL' }])).toBe(
      'GLOBAL',
    );
    expect(requiredScopeKind([{ scopeKind: 'SINGLE_BRANCH' }, { scopeKind: 'MULTI_BRANCH' }])).toBe(
      'MULTI_BRANCH',
    );
  });

  it('aucun rôle typé : pas de règle', () => {
    expect(requiredScopeKind([])).toBeNull();
    expect(requiredScopeKind([{ scopeKind: null }])).toBeNull();
  });

  it('Global : exactement le périmètre global', () => {
    expect(scopeMatchesKind('GLOBAL', global)).toBe(true);
    expect(scopeMatchesKind('GLOBAL', oneBranch)).toBe(false);
  });

  it('plusieurs agences : une ou plusieurs, jamais Global ni aucune', () => {
    expect(scopeMatchesKind('MULTI_BRANCH', oneBranch)).toBe(true);
    expect(scopeMatchesKind('MULTI_BRANCH', twoBranches)).toBe(true);
    expect(scopeMatchesKind('MULTI_BRANCH', global)).toBe(false);
    expect(scopeMatchesKind('MULTI_BRANCH', [])).toBe(false);
  });

  it('une seule agence : exactement une', () => {
    expect(scopeMatchesKind('SINGLE_BRANCH', oneBranch)).toBe(true);
    expect(scopeMatchesKind('SINGLE_BRANCH', twoBranches)).toBe(false);
    expect(scopeMatchesKind('SINGLE_BRANCH', global)).toBe(false);
  });
});
