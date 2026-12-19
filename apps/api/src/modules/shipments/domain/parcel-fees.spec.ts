import { describe, expect, it } from 'vitest';
import { parcelFees } from './parcel-fees.js';

const costs = {
  deliveryCostMillimes: 8000n,
  mediumSupplementMillimes: 3000n,
  largeSupplementMillimes: 6000n,
};

describe('DS-03 §4.2 et décision n° 99 : frais de livraison = base + supplément de taille (TTC, décision n° 112)', () => {
  it('Petit : tarif de base du compte', () => {
    expect(
      parcelFees({ size: 'P', insurance: false, costs, insuranceFeeMillimes: 10_000n }),
    ).toEqual({
      deliveryFeeMillimes: 8000n,
      insuranceFeeMillimes: null,
    });
  });

  it('Moyen : base + supplément Moyen (ex. +3 DT)', () => {
    expect(
      parcelFees({ size: 'M', insurance: false, costs, insuranceFeeMillimes: 10_000n })
        .deliveryFeeMillimes,
    ).toBe(11_000n);
  });

  it('Grand : base + supplément Grand (ex. +6 DT)', () => {
    expect(
      parcelFees({ size: 'G', insurance: false, costs, insuranceFeeMillimes: 10_000n })
        .deliveryFeeMillimes,
    ).toBe(14_000n);
  });

  it('DS-03 §4.2 : l’assurance Premium (+10 DT TTC) est enregistrée à part, facturée à la livraison', () => {
    expect(
      parcelFees({ size: 'P', insurance: true, costs, insuranceFeeMillimes: 10_000n })
        .insuranceFeeMillimes,
    ).toBe(10_000n);
  });
});
