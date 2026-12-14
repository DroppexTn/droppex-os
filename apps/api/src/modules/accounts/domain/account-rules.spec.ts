import { describe, expect, it } from 'vitest';
import {
  ageOn,
  countDocuments,
  documentProblems,
  legalIdentityProblems,
  pickupAddressLimit,
} from './account-rules.js';

const individual = { fiscalType: 'INDIVIDUAL' as const, cin: '01234567', rne: null };

describe('Décision n° 74 : âge minimum de 18 ans', () => {
  it('n° 74 âge : 18 ans le jour même de l’anniversaire est accepté', () => {
    expect(ageOn('2008-12-14', '2026-12-14')).toBe(18);
    expect(legalIdentityProblems({ ...individual, birthDate: '2008-12-14' }, '2026-12-14')).toEqual(
      [],
    );
  });

  it('n° 74 âge : 17 ans et 364 jours est refusé', () => {
    expect(ageOn('2008-12-15', '2026-12-14')).toBe(17);
    expect(legalIdentityProblems({ ...individual, birthDate: '2008-12-15' }, '2026-12-14')).toEqual(
      [{ path: 'birthDate', code: 'ACCOUNT_UNDERAGE' }],
    );
  });

  it('n° 74 âge : né un 29 février, majeur le 1er mars des années non bissextiles', () => {
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageOn('2008-02-29', '2026-03-01')).toBe(18);
  });
});

describe('Décision n° 73 : pièces légales selon le type fiscal', () => {
  it('n° 73 personne physique : CIN et date de naissance obligatoires', () => {
    expect(
      legalIdentityProblems(
        { fiscalType: 'INDIVIDUAL', cin: null, birthDate: null, rne: null },
        '2026-12-14',
      ),
    ).toEqual([
      { path: 'cin', code: 'ACCOUNT_CIN_REQUIRED' },
      { path: 'birthDate', code: 'ACCOUNT_BIRTH_DATE_REQUIRED' },
    ]);
  });

  it('n° 73 personne morale : RNE obligatoire, ni CIN ni date de naissance exigés', () => {
    expect(
      legalIdentityProblems(
        { fiscalType: 'COMPANY', cin: null, birthDate: null, rne: null },
        '2026-12-14',
      ),
    ).toEqual([{ path: 'rne', code: 'ACCOUNT_RNE_REQUIRED' }]);
    expect(
      legalIdentityProblems(
        { fiscalType: 'COMPANY', cin: null, birthDate: null, rne: 'B0123456' },
        '2026-12-14',
      ),
    ).toEqual([]);
  });
});

describe('DS-03 §1.1 : adresses de ramassage', () => {
  it('DS-03 §1.1 Lite : une seule adresse ; Pro : sans limite (DS-04 §10)', () => {
    expect(pickupAddressLimit('LITE')).toBe(1);
    expect(pickupAddressLimit('PRO')).toBeNull();
  });
});

describe('Décision n° 88 : images des pièces légales', () => {
  it('n° 88 : personne physique sans image de CIN refusée', () => {
    expect(documentProblems('INDIVIDUAL', { CIN: 0, PATENTE_RNE: 2 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: 'CIN' },
    ]);
  });

  it('n° 88 : personne morale sans image de patente ou RNE refusée', () => {
    expect(documentProblems('COMPANY', { CIN: 1, PATENTE_RNE: 0 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: 'PATENTE_RNE' },
    ]);
  });

  it('n° 88 : une image de la catégorie exigée suffit', () => {
    expect(documentProblems('INDIVIDUAL', { CIN: 1, PATENTE_RNE: 0 }, 5)).toEqual([]);
    expect(documentProblems('COMPANY', { CIN: 0, PATENTE_RNE: 1 }, 5)).toEqual([]);
  });

  it('n° 88 : 5 images par catégorie acceptées, 6 refusées', () => {
    expect(documentProblems('INDIVIDUAL', { CIN: 5, PATENTE_RNE: 5 }, 5)).toEqual([]);
    expect(documentProblems('INDIVIDUAL', { CIN: 6, PATENTE_RNE: 0 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_LIMIT', kind: 'CIN' },
    ]);
  });

  it('compte les images par catégorie', () => {
    expect(countDocuments([{ kind: 'CIN' }, { kind: 'CIN' }, { kind: 'PATENTE_RNE' }])).toEqual({
      CIN: 2,
      PATENTE_RNE: 1,
    });
  });
});
