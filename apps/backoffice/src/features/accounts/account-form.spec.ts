import type { Account } from '@droppex/api-client';
import { describe, expect, it } from 'vitest';
import { makeAccount } from '@/test/fixtures';
import { i18n } from '@/shared/i18n';
import {
  accountSchema,
  createBody,
  EMPTY_ACCOUNT,
  fromAccount,
  isAdult,
  updateBody,
  type AccountFormValues,
} from './account-form';

const TODAY = '2026-12-14';
const t = i18n.t.bind(i18n);

const valid: AccountFormValues = {
  ...EMPTY_ACCOUNT,
  branchId: 'b1',
  ownerName: 'Amira Ben Salah',
  businessName: 'Boutique Amira',
  cin: '01234567',
  birthDate: '1990-05-01',
  documents: { CIN: ['f1'], PATENTE_RNE: [], RIB: [] },
  phone1: '98450123',
  email: 'Amira@Example.TN ',
  governorateId: 'g1',
  delegationId: 'd1',
  address: 'Rue de Marseille 12',
  deliveryCost: '7,5',
  returnCost: '4',
  mediumSupplement: '3',
  largeSupplement: '6,5',
};

const issuesOf = (values: AccountFormValues, mode: 'create' | 'edit' = 'create') => {
  const result = accountSchema(t, mode, TODAY).safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('Décision n° 74 : 18 ans révolus à Tunis', () => {
  it('majeur le jour de ses 18 ans, pas la veille', () => {
    expect(isAdult('2008-12-14', TODAY)).toBe(true);
    expect(isAdult('2008-12-15', TODAY)).toBe(false);
  });

  it('né un 29 février : majeur le 1er mars d’une année non bissextile', () => {
    expect(isAdult('2008-02-29', '2026-02-28')).toBe(false);
    expect(isAdult('2008-02-29', '2026-03-01')).toBe(true);
  });
});

describe('Formulaire d’un compte client', () => {
  it('accepte un compte complet', () => {
    expect(issuesOf(valid)).toEqual([]);
  });

  it('n° 73 : personne physique sans CIN ni date de naissance refusée, mineur refusé', () => {
    expect(issuesOf({ ...valid, cin: '', birthDate: '' })).toEqual(['cin', 'birthDate']);
    expect(issuesOf({ ...valid, cin: '1234' })).toEqual(['cin']);
    expect(issuesOf({ ...valid, birthDate: '2010-01-01' })).toEqual(['birthDate']);
  });

  it('n° 73 et 88 : personne morale sans RNE ni image de patente / RNE refusée', () => {
    expect(issuesOf({ ...valid, fiscalType: 'COMPANY' }).sort()).toEqual([
      'documents.PATENTE_RNE',
      'rne',
    ]);
  });

  it('n° 88 : image de CIN exigée à la création, pas à la modification', () => {
    const values = { ...valid, documents: { CIN: [], PATENTE_RNE: [], RIB: [] } };
    expect(issuesOf(values)).toEqual(['documents.CIN']);
    expect(issuesOf(values, 'edit')).toEqual([]);
  });

  it('n° 87 : une autre adresse de ramassage doit être complète', () => {
    expect(issuesOf({ ...valid, pickupSame: false }).sort()).toEqual([
      'pickupAddress.address',
      'pickupAddress.delegationId',
      'pickupAddress.governorateId',
    ]);
  });

  it('règle d’or n° 2, décision 99 : coûts et suppléments obligatoires, 3 décimales au plus', () => {
    expect(issuesOf({ ...valid, deliveryCost: '7,1234', returnCost: '' })).toEqual([
      'deliveryCost',
      'returnCost',
    ]);
    expect(issuesOf({ ...valid, mediumSupplement: '', largeSupplement: '-6' })).toEqual([
      'mediumSupplement',
      'largeSupplement',
    ]);
  });

  it('corps de création : millimes, +216, adresse du compte recopiée, images par catégorie', () => {
    const body = createBody(valid);
    expect(body).toMatchObject({
      deliveryCostMillimes: 7_500,
      returnCostMillimes: 4_000,
      mediumSupplementMillimes: 3_000,
      largeSupplementMillimes: 6_500,
      phone1: '+21698450123',
      phone2: null,
      email: 'amira@example.tn',
      rne: null,
      pickupAddress: { address: 'Rue de Marseille 12', delegationId: 'd1' },
      documents: [{ kind: 'CIN', fileId: 'f1' }],
      locale: 'fr',
      offer: 'LITE',
      credentialsDelivery: 'EMAIL',
    });
    expect(body.pickupAddress).not.toHaveProperty('label');
  });

  it('n° 90 : personne physique sans raison sociale, patente ni image de patente / RNE', () => {
    const body = createBody({
      ...valid,
      legalName: 'Société restée du choix précédent',
      patente: 'P-1',
      documents: { CIN: ['f1'], PATENTE_RNE: ['f2'], RIB: [] },
    });
    expect(body).toMatchObject({ legalName: null, patente: null });
    expect(body.documents).toEqual([{ kind: 'CIN', fileId: 'f1' }]);

    const company = createBody({
      ...valid,
      fiscalType: 'COMPANY',
      rne: 'B123',
      legalName: 'Amira SARL',
      patente: 'P-1',
      documents: { CIN: ['f1'], PATENTE_RNE: ['f2'], RIB: [] },
    });
    expect(company).toMatchObject({ legalName: 'Amira SARL', patente: 'P-1', cin: null });
    expect(company.documents).toEqual([
      { kind: 'PATENTE_RNE', fileId: 'f2' },
      { kind: 'CIN', fileId: 'f1' },
    ]);
  });

  it('modification : seuls les champs changés partent, avec la version', () => {
    const account: Account = makeAccount({ version: 4 });
    const values = fromAccount(account);
    expect(updateBody(values, account)).toBeNull();
    expect(
      updateBody(
        { ...values, deliveryCost: '9', largeSupplement: '7', phone2: '22111222' },
        account,
      ),
    ).toEqual({
      deliveryCostMillimes: 9_000,
      largeSupplementMillimes: 7_000,
      phone2: '+21622111222',
      version: 4,
    });
  });

  it('Décision 98 : e-mail facultatif ; sans e-mail, null et accès copiés seulement', () => {
    expect(issuesOf({ ...valid, email: '' })).toEqual([]);
    expect(issuesOf({ ...valid, email: 'pas-un-email' })).toEqual(['email']);
    expect(createBody({ ...valid, email: '  ', credentialsDelivery: 'EMAIL' })).toMatchObject({
      email: null,
      credentialsDelivery: 'COPY',
    });
  });

  it('Décision 98 : e-mail vidé sur la fiche : null envoyé ; fiche sans e-mail lue vide', () => {
    const account = makeAccount({ version: 3 });
    expect(updateBody({ ...fromAccount(account), email: '' }, account)).toEqual({
      email: null,
      version: 3,
    });
    const without = makeAccount({ email: null });
    expect(fromAccount(without).email).toBe('');
    expect(updateBody(fromAccount(without), without)).toBeNull();
  });

  it('passage en personne morale : CIN et date de naissance effacées, RNE envoyé', () => {
    const account = makeAccount();
    const body = updateBody(
      { ...fromAccount(account), fiscalType: 'COMPANY', rne: 'B123' },
      account,
    );
    expect(body).toMatchObject({ fiscalType: 'COMPANY', rne: 'B123', cin: null, birthDate: null });
  });
});

/** RIB valide : 18 chiffres suivis de la clé calculée (mêmes exemples que le serveur) */
function ribWithKey(base: string): string {
  return base + (97n - ((BigInt(base) * 100n) % 97n)).toString().padStart(2, '0');
}

describe('DS-07 §3.1 : nombre de livraisons du Pack Prépayé (décision n° 97)', () => {
  const prepaid: AccountFormValues = { ...valid, billingMode: 'PREPAID', prepaidBalance: '100' };

  it('DS-07 §3.1 Pack Prépayé : nombre exigé, entier de 1 à 100 000', () => {
    expect(issuesOf(prepaid)).toEqual([]);
    expect(issuesOf({ ...prepaid, prepaidBalance: '1 000' })).toEqual([]);
    for (const wrong of ['', '0', '2,5', 'abc', '100001']) {
      expect(issuesOf({ ...prepaid, prepaidBalance: wrong })).toEqual(['prepaidBalance']);
    }
  });

  it('DS-07 §3.1 hors Pack Prépayé : nombre ignoré et envoyé vide', () => {
    expect(issuesOf({ ...valid, prepaidBalance: 'abc' })).toEqual([]);
    expect(createBody({ ...valid, prepaidBalance: '100' }).prepaidBalance).toBeNull();
    expect(createBody({ ...prepaid, prepaidBalance: '1 000' }).prepaidBalance).toBe(1000);
  });

  it('DS-07 §3.1 modification : seul le nombre changé part', () => {
    const account = makeAccount({ billingMode: 'PREPAID', prepaidBalance: 100 });
    expect(fromAccount(account).prepaidBalance).toBe('100');
    expect(updateBody({ ...fromAccount(account), prepaidBalance: '150' }, account)).toEqual({
      prepaidBalance: 150,
      version: account.version,
    });
  });
});

describe('Décision n° 91 : RIB du compte client', () => {
  const rib = ribWithKey('080080000123456789');
  const transfer: AccountFormValues = {
    ...valid,
    payoutMethod: 'BANK_TRANSFER',
    rib: `08 008 0000123456789 ${rib.slice(18)}`,
    documents: { CIN: ['f1'], PATENTE_RNE: [], RIB: ['r1'] },
  };

  it('n° 91 : en virement, RIB et image du RIB exigés ; en espèces, rien', () => {
    expect(issuesOf(transfer)).toEqual([]);
    expect(
      issuesOf({ ...transfer, rib: '', documents: { ...transfer.documents, RIB: [] } }),
    ).toEqual(['rib', 'documents.RIB']);
    expect(issuesOf({ ...valid, rib: '', payoutMethod: 'CASH' })).toEqual([]);
  });

  it('n° 91 : 20 chiffres et clé juste', () => {
    const messages = (value: string) => {
      const result = accountSchema(t, 'create', TODAY).safeParse({ ...transfer, rib: value });
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(messages('1234')).toEqual(['20 chiffres attendus.']);
    expect(messages(`${rib.slice(0, 18)}${rib.slice(18) === '00' ? '01' : '00'}`)).toEqual([
      'Clé du RIB incorrecte : vérifiez le numéro.',
    ]);
  });

  it('n° 91 : corps — RIB en chiffres et pièce RIB en virement, ni l’un ni l’autre en espèces', () => {
    const body = createBody(transfer);
    expect(body.rib).toBe(rib);
    expect(body.documents).toEqual([
      { kind: 'CIN', fileId: 'f1' },
      { kind: 'RIB', fileId: 'r1' },
    ]);
    const cash = createBody({ ...transfer, payoutMethod: 'CASH' });
    expect(cash.rib).toBeNull();
    expect(cash.documents).toEqual([{ kind: 'CIN', fileId: 'f1' }]);
  });

  it('n° 91 : modification — passer en virement demande d’abord une pièce RIB jointe', () => {
    const values = { ...fromAccount(makeAccount()), payoutMethod: 'BANK_TRANSFER' as const, rib };
    const issues = (missing: boolean) => {
      const result = accountSchema(t, 'edit', TODAY, missing).safeParse(values);
      return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
    };
    expect(issues(true)).toEqual(['payoutMethod']);
    expect(issues(false)).toEqual([]);
    expect(updateBody(values, makeAccount({ version: 2 }))).toMatchObject({
      payoutMethod: 'BANK_TRANSFER',
      rib,
      version: 2,
    });
  });
});
