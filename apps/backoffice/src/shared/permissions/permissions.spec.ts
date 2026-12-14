import { describe, expect, it } from 'vitest';
import { compareLevels, featureLabelKey, hasLevel, levelOf } from './permissions';

describe('DAT §10 : niveaux de droits', () => {
  it('une fonction absente vaut Masqué', () => {
    expect(levelOf({}, 'access')).toBe('HIDDEN');
    expect(hasLevel({}, 'access', 'READ')).toBe(false);
  });

  it('Masqué < Lecture < Édition < Validation', () => {
    const permissions = { access: 'WRITE' } as const;
    expect(hasLevel(permissions, 'access', 'READ')).toBe(true);
    expect(hasLevel(permissions, 'access', 'WRITE')).toBe(true);
    expect(hasLevel(permissions, 'access', 'APPROVE')).toBe(false);
    expect(compareLevels('APPROVE', 'READ')).toBeGreaterThan(0);
    expect(compareLevels('HIDDEN', 'HIDDEN')).toBe(0);
  });

  it('libellé d’une fonction à plusieurs niveaux : les points deviennent des _', () => {
    expect(featureLabelKey('ops.dock.rectify')).toBe('access:features.ops_dock_rectify');
    expect(featureLabelKey('access')).toBe('access:features.access');
  });
});
