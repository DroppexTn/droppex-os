import { describe, expect, it } from 'vitest';
import {
  assignedSubAccountIds,
  isAssignableProfile,
  isOwnerRole,
  isTeamProfile,
  teamScopes,
} from './team-rules.js';

describe('DS-04 §3.1 : profils de l’équipe Pro (décision n° 106)', () => {
  it('les quatre profils de collaborateur, jamais le gérant ni le Marchand Lite', () => {
    expect(isTeamProfile('PRO_CONFIRMATEUR')).toBe(true);
    expect(isTeamProfile('PRO_COMPTABLE')).toBe(true);
    expect(isTeamProfile('PRO_GERANT')).toBe(false);
    expect(isTeamProfile('MARCHAND_LITE')).toBe(false);
    expect(isTeamProfile(null)).toBe(false);
    expect(isOwnerRole('PRO_GERANT')).toBe(true);
    expect(isOwnerRole('MARCHAND_LITE')).toBe(true);
    expect(isOwnerRole('PRO_CONFIRMATEUR')).toBe(false);
  });

  it('ligne 9 : Confirmateur, Agent SAV et Magasinier (provisoire) affectables, Comptable toutes boutiques', () => {
    expect(isAssignableProfile('PRO_CONFIRMATEUR')).toBe(true);
    expect(isAssignableProfile('PRO_AGENT_SAV')).toBe(true);
    expect(isAssignableProfile('PRO_MAGASINIER')).toBe(true);
    expect(isAssignableProfile('PRO_COMPTABLE')).toBe(false);
  });
});

describe('DAT §10 : périmètre d’un collaborateur', () => {
  it('toujours le compte, puis les boutiques affectées sans doublon et triées', () => {
    expect(teamScopes('acc', ['b', 'a', 'b'])).toEqual([
      { scopeType: 'ACCOUNT', scopeId: 'acc' },
      { scopeType: 'SUB_ACCOUNT', scopeId: 'a' },
      { scopeType: 'SUB_ACCOUNT', scopeId: 'b' },
    ]);
    expect(teamScopes('acc', [])).toEqual([{ scopeType: 'ACCOUNT', scopeId: 'acc' }]);
  });

  it('relit les boutiques affectées depuis les lignes de périmètre', () => {
    expect(
      assignedSubAccountIds([
        { scopeType: 'ACCOUNT', scopeId: 'acc' },
        { scopeType: 'SUB_ACCOUNT', scopeId: 'b' },
        { scopeType: 'SUB_ACCOUNT', scopeId: 'a' },
      ]),
    ).toEqual(['a', 'b']);
  });
});
