import { describe, expect, it } from 'vitest';
import {
  ageOn,
  countDocuments,
  documentProblems,
  isValidRib,
  legalIdentityProblems,
  pickupAddressLimit,
  prepaidProblems,
  ribProblems,
  salesRepCoversBranch,
  seesAllAccounts,
} from './account-rules.js';

const individual = { fiscalType: 'INDIVIDUAL' as const, cin: '01234567', rne: null };

describe('DS-07 §3.1 : nombre de livraisons du Pack Prépayé (décision n° 97)', () => {
  it('DS-07 §3.1 Pack Prépayé : le nombre de livraisons est obligatoire', () => {
    expect(prepaidProblems('PREPAID', null)).toEqual([
      { path: 'prepaidBalance', code: 'ACCOUNT_PREPAID_BALANCE_REQUIRED' },
    ]);
    expect(prepaidProblems('PREPAID', 100)).toEqual([]);
  });

  it('DS-07 §3.1 facturation directe ou mensuelle : aucun nombre exigé', () => {
    expect(prepaidProblems('DIRECT', null)).toEqual([]);
    expect(prepaidProblems('MONTHLY', null)).toEqual([]);
  });
});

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
    expect(documentProblems('INDIVIDUAL', 'CASH', { CIN: 0, PATENTE_RNE: 2, RIB: 0 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: 'CIN' },
    ]);
  });

  it('n° 88 : personne morale sans image de patente ou RNE refusée', () => {
    expect(documentProblems('COMPANY', 'CASH', { CIN: 1, PATENTE_RNE: 0, RIB: 0 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: 'PATENTE_RNE' },
    ]);
  });

  it('n° 88 : une image de la catégorie exigée suffit', () => {
    expect(documentProblems('INDIVIDUAL', 'CASH', { CIN: 1, PATENTE_RNE: 0, RIB: 0 }, 5)).toEqual(
      [],
    );
    expect(documentProblems('COMPANY', 'CASH', { CIN: 0, PATENTE_RNE: 1, RIB: 0 }, 5)).toEqual([]);
  });

  it('n° 88 : 5 images par catégorie acceptées, 6 refusées', () => {
    expect(documentProblems('INDIVIDUAL', 'CASH', { CIN: 5, PATENTE_RNE: 5, RIB: 0 }, 5)).toEqual(
      [],
    );
    expect(documentProblems('INDIVIDUAL', 'CASH', { CIN: 6, PATENTE_RNE: 0, RIB: 0 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_LIMIT', kind: 'CIN' },
    ]);
  });

  it('compte les images par catégorie', () => {
    expect(countDocuments([{ kind: 'CIN' }, { kind: 'CIN' }, { kind: 'PATENTE_RNE' }])).toEqual({
      CIN: 2,
      PATENTE_RNE: 1,
      RIB: 0,
    });
  });
});

/** RIB d'exemple : 18 chiffres (banque, agence, compte) suivis de la clé calculée */
function ribWithKey(base: string): string {
  const key = 97n - ((BigInt(base) * 100n) % 97n);
  return base + key.toString().padStart(2, '0');
}

describe('Décision n° 91 : RIB du compte client', () => {
  const valid = ribWithKey('080080000123456789');

  it('n° 91 : 20 chiffres dont la clé est juste', () => {
    expect(valid).toHaveLength(20);
    expect(isValidRib(valid)).toBe(true);
  });

  it('n° 91 : clé fausse, 19 chiffres ou lettres refusés', () => {
    const wrongKey =
      valid.slice(0, 18) + String((Number(valid.slice(18)) + 1) % 100).padStart(2, '0');
    expect(isValidRib(wrongKey)).toBe(false);
    expect(isValidRib(valid.slice(1))).toBe(false);
    expect(isValidRib(`${valid.slice(0, 19)}A`)).toBe(false);
  });

  it('n° 91 : obligatoire en virement, facultatif en espèces, clé toujours vérifiée', () => {
    expect(ribProblems('BANK_TRANSFER', null)).toEqual([
      { path: 'rib', code: 'ACCOUNT_RIB_REQUIRED' },
    ]);
    expect(ribProblems('BANK_TRANSFER', valid)).toEqual([]);
    expect(ribProblems('CASH', null)).toEqual([]);
    expect(ribProblems('BANK_TRANSFER', '12345678901234567890')).toEqual([
      { path: 'rib', code: 'ACCOUNT_RIB_INVALID' },
    ]);
  });

  it('n° 91 : en virement, au moins une pièce RIB en plus de la pièce légale', () => {
    expect(
      documentProblems('INDIVIDUAL', 'BANK_TRANSFER', { CIN: 1, PATENTE_RNE: 0, RIB: 0 }, 5),
    ).toEqual([{ path: 'documents', code: 'ACCOUNT_DOCUMENT_REQUIRED', kind: 'RIB' }]);
    expect(
      documentProblems('INDIVIDUAL', 'BANK_TRANSFER', { CIN: 1, PATENTE_RNE: 0, RIB: 1 }, 5),
    ).toEqual([]);
    expect(documentProblems('INDIVIDUAL', 'CASH', { CIN: 1, PATENTE_RNE: 0, RIB: 0 }, 5)).toEqual(
      [],
    );
    expect(documentProblems('COMPANY', 'CASH', { CIN: 0, PATENTE_RNE: 1, RIB: 6 }, 5)).toEqual([
      { path: 'documents', code: 'ACCOUNT_DOCUMENT_LIMIT', kind: 'RIB' },
    ]);
  });
});

describe('Décision n° 93 : portefeuille et commercial responsable', () => {
  it('seul le niveau Validation voit tous les comptes du périmètre', () => {
    expect(seesAllAccounts('APPROVE')).toBe(true);
    expect(seesAllAccounts('WRITE')).toBe(false);
    expect(seesAllAccounts('READ')).toBe(false);
    expect(seesAllAccounts(undefined)).toBe(false);
  });

  it('le responsable doit couvrir l’agence du compte', () => {
    expect(salesRepCoversBranch({ global: true, branchIds: [] }, 'b1')).toBe(true);
    expect(salesRepCoversBranch({ global: false, branchIds: ['b1', 'b2'] }, 'b2')).toBe(true);
    expect(salesRepCoversBranch({ global: false, branchIds: ['b1'] }, 'b2')).toBe(false);
  });
});
