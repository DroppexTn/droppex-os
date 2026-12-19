import { describe, expect, it } from 'vitest';
import {
  INITIAL_PARCEL_STATE,
  PARCEL_STATES,
  canTransition,
  isDraft,
} from './parcel-state-machine.js';

describe('DAT §12 : machine à états du colis (table unique des transitions)', () => {
  it('DS-01 §1 : tous les états du cycle de vie existent', () => {
    for (const state of [
      'EXCR',
      'END',
      'RAM',
      'EDEP',
      'TRNS',
      'RDEP',
      'ENCR',
      'TNT1',
      'TNT2',
      'LIVR',
      'ENCS',
      'PAYE',
      'PRTR',
      'RTRN',
      'REX',
      'ANNL',
      'PERDU',
      'LITIGE_LIVREUR',
    ]) {
      expect(PARCEL_STATES).toContain(state);
    }
  });

  it('DS-01 §1 EXCR : un colis naît en Expédition Créée', () => {
    expect(INITIAL_PARCEL_STATE).toBe('EXCR');
  });

  it('DAT §12 : EXCR → END (manifeste validé) est permis, EXCR → LIVR ne l’est pas', () => {
    expect(canTransition('EXCR', 'END')).toBe(true);
    expect(canTransition('EXCR', 'LIVR')).toBe(false);
  });

  it('RG-OP-02 cas A et B : END → EXCR (détaché) et EXCR → RAM (scan direct)', () => {
    expect(canTransition('END', 'EXCR')).toBe(true);
    expect(canTransition('EXCR', 'RAM')).toBe(true);
  });

  it('DAT §12 : PERDU possible depuis tout état non final après enquête (§13.6.1)', () => {
    expect(canTransition('ENCR', 'PERDU')).toBe(true);
    expect(canTransition('TRNS', 'PERDU')).toBe(true);
    expect(canTransition('PAYE', 'PERDU')).toBe(false);
  });

  it('DS-03 §5.1 : seul un colis EXCR est un brouillon modifiable ou supprimable', () => {
    expect(isDraft('EXCR')).toBe(true);
    expect(isDraft('END')).toBe(false);
    expect(isDraft('LIVR')).toBe(false);
  });
});
