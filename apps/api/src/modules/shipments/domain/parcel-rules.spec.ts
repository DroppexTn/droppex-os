import { describe, expect, it } from 'vitest';
import { TN_PHONE, parcelProblems, type ParcelRulesInput } from './parcel-rules.js';

const base: ParcelRulesInput = {
  size: 'P',
  service: 'DELIVERY',
  exchangeDescription: null,
  offer: 'PRO',
  subAccountId: null,
  orderId: null,
  openingAllowed: null,
  fragile: false,
  timeSlot: null,
  assignedSubAccountIds: [],
};

const codes = (input: ParcelRulesInput) => parcelProblems(input).map((p) => p.code);

describe('DS-03 §4.2 : règles de la création d’un colis', () => {
  it('DS-03 §4.2 : un mobile tunisien fait 8 chiffres et commence par 2, 4, 5, 7 ou 9', () => {
    expect(TN_PHONE.test('22334455')).toBe(true);
    expect(TN_PHONE.test('98765432')).toBe(true);
    expect(TN_PHONE.test('12345678')).toBe(false);
    expect(TN_PHONE.test('2233445')).toBe(false);
    expect(TN_PHONE.test('223344556')).toBe(false);
  });

  it('décision n° 112 : la taille TG n’est pas proposée au marchand', () => {
    expect(codes({ ...base, size: 'TG' })).toContain('PARCEL_SIZE_NOT_ALLOWED');
    expect(codes({ ...base, size: 'G' })).toEqual([]);
  });

  it('décision n° 110 (AV-18 ouvert) : le service Récupération est refusé', () => {
    expect(codes({ ...base, service: 'PICKUP_RETURN' })).toContain('PARCEL_SERVICE_NOT_AVAILABLE');
  });

  it('DS-04 §4.1.5 : la nature de l’article à récupérer est obligatoire en Livraison + échange', () => {
    expect(codes({ ...base, service: 'DELIVERY_EXCHANGE' })).toContain(
      'PARCEL_EXCHANGE_DESCRIPTION_REQUIRED',
    );
    expect(
      codes({ ...base, service: 'DELIVERY_EXCHANGE', exchangeDescription: 'Robe taille M' }),
    ).toEqual([]);
  });

  it('décision n° 114 : les champs Pro sont refusés sur un compte Lite', () => {
    const lite = { ...base, offer: 'LITE' as const };
    expect(codes(lite)).toEqual([]);
    expect(codes({ ...lite, orderId: 'CMD-1' })).toContain('PARCEL_PRO_FIELD_NOT_ALLOWED');
    expect(codes({ ...lite, fragile: true })).toContain('PARCEL_PRO_FIELD_NOT_ALLOWED');
    expect(codes({ ...lite, timeSlot: 'MORNING' as const })).toContain(
      'PARCEL_PRO_FIELD_NOT_ALLOWED',
    );
    expect(codes({ ...lite, openingAllowed: true })).toContain('PARCEL_PRO_FIELD_NOT_ALLOWED');
    expect(codes({ ...lite, subAccountId: 'b1' })).toContain('PARCEL_PRO_FIELD_NOT_ALLOWED');
  });

  it('DS-04 §3.1 ligne 9 : un membre affecté crée dans une de ses boutiques, obligatoirement', () => {
    const assigned = { ...base, assignedSubAccountIds: ['b1', 'b2'] };
    expect(codes({ ...assigned, subAccountId: null })).toContain('SUB_ACCOUNT_NOT_FOUND');
    expect(codes({ ...assigned, subAccountId: 'b3' })).toContain('SUB_ACCOUNT_NOT_FOUND');
    expect(codes({ ...assigned, subAccountId: 'b2' })).toEqual([]);
  });

  it('décision n° 114 : sans affectation, la boutique est facultative', () => {
    expect(codes({ ...base, subAccountId: null })).toEqual([]);
    expect(codes({ ...base, subAccountId: 'b1' })).toEqual([]);
  });
});
