import { describe, expect, it } from 'vitest';
import { fitScopeToKind, mixedScopeKinds, requiredScopeKind, scopeMatchesKind } from './scope-kind';

const A = 'a';
const B = 'b';

describe('Décision 59 : périmètre imposé par les rôles', () => {
  it('Décision 59 : le plus large des rôles s’applique', () => {
    expect(requiredScopeKind([])).toBeNull();
    expect(requiredScopeKind([{ scopeKind: null }])).toBeNull();
    expect(requiredScopeKind([{ scopeKind: 'SINGLE_BRANCH' }])).toBe('SINGLE_BRANCH');
    expect(requiredScopeKind([{ scopeKind: 'SINGLE_BRANCH' }, { scopeKind: 'MULTI_BRANCH' }])).toBe(
      'MULTI_BRANCH',
    );
    expect(requiredScopeKind([{ scopeKind: 'MULTI_BRANCH' }, { scopeKind: 'GLOBAL' }])).toBe(
      'GLOBAL',
    );
  });

  it('Décision 59 : rôles de types différents signalés', () => {
    expect(mixedScopeKinds([{ scopeKind: 'GLOBAL' }, { scopeKind: 'GLOBAL' }])).toBe(false);
    expect(mixedScopeKinds([{ scopeKind: 'GLOBAL' }, { scopeKind: 'SINGLE_BRANCH' }])).toBe(true);
  });

  it('Décision 59 : le périmètre est ajusté en gardant les agences possibles', () => {
    const two = { mode: 'BRANCH' as const, branchIds: [A, B] };
    expect(fitScopeToKind(two, 'GLOBAL')).toEqual({ mode: 'GLOBAL', branchIds: [] });
    expect(fitScopeToKind(two, 'MULTI_BRANCH')).toEqual(two);
    expect(fitScopeToKind(two, 'SINGLE_BRANCH')).toEqual({ mode: 'BRANCH', branchIds: [A] });
    expect(fitScopeToKind({ mode: 'GLOBAL', branchIds: [] }, 'SINGLE_BRANCH')).toEqual({
      mode: 'BRANCH',
      branchIds: [],
    });
    expect(fitScopeToKind(two, null)).toEqual(two);
  });

  it('Décision 59 : contrôle identique au serveur', () => {
    expect(scopeMatchesKind({ mode: 'GLOBAL', branchIds: [] }, 'GLOBAL')).toBe(true);
    expect(scopeMatchesKind({ mode: 'BRANCH', branchIds: [A] }, 'GLOBAL')).toBe(false);
    expect(scopeMatchesKind({ mode: 'BRANCH', branchIds: [A, B] }, 'MULTI_BRANCH')).toBe(true);
    expect(scopeMatchesKind({ mode: 'BRANCH', branchIds: [] }, 'MULTI_BRANCH')).toBe(false);
    expect(scopeMatchesKind({ mode: 'GLOBAL', branchIds: [] }, 'MULTI_BRANCH')).toBe(false);
    expect(scopeMatchesKind({ mode: 'BRANCH', branchIds: [A] }, 'SINGLE_BRANCH')).toBe(true);
    expect(scopeMatchesKind({ mode: 'BRANCH', branchIds: [A, B] }, 'SINGLE_BRANCH')).toBe(false);
  });
});
