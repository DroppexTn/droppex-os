import { describe, expect, it } from 'vitest';
import {
  canSeeSubAccount,
  normalizeSubAccountName,
  sameSubAccountName,
  subAccountsWritable,
  visibleSubAccountIds,
} from './sub-account-rules.js';

describe('DS-04 §10.1 : nom commercial d’une boutique (décision n° 104)', () => {
  it('garde le nom sans espaces de bord ni espaces doublés', () => {
    expect(normalizeSubAccountName('  Maison   Amira ')).toBe('Maison Amira');
  });

  it('deux noms qui ne diffèrent que par la casse ou les espaces sont le même nom', () => {
    expect(sameSubAccountName('Maison Amira', 'maison  AMIRA')).toBe(true);
    expect(sameSubAccountName('Maison Amira', 'Maison Amira 2')).toBe(false);
  });
});

describe('DS-03 §1.1 : fonction réservée à l’offre Pro (décision n° 105 : gelée en Lite)', () => {
  it('écriture permise en Pro seulement', () => {
    expect(subAccountsWritable('PRO')).toBe(true);
    expect(subAccountsWritable('LITE')).toBe(false);
  });
});

describe('DS-04 §3.1 ligne 9 : boutiques visibles « selon affectation »', () => {
  it('sans affectation, toutes les boutiques du compte', () => {
    expect(canSeeSubAccount([], 'b1')).toBe(true);
    expect(visibleSubAccountIds([])).toBeUndefined();
  });

  it('avec une affectation, seulement les boutiques affectées', () => {
    expect(canSeeSubAccount(['b1', 'b2'], 'b2')).toBe(true);
    expect(canSeeSubAccount(['b1', 'b2'], 'b3')).toBe(false);
    expect(visibleSubAccountIds(['b1'])).toEqual(['b1']);
  });
});
