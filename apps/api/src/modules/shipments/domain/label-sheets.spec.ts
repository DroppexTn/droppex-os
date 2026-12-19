import { describe, expect, it } from 'vitest';
import { labelQrPayload } from './label-qr.js';
import { labelCount, labelSlots, pageCount, paginate } from './label-sheets.js';

const single = { ref: 'S4568765437', cartonsCount: 1, exchange: null };
const triple = { ref: 'S1000000001', cartonsCount: 3, exchange: null };
const withExchange = {
  ref: 'S2000000002',
  cartonsCount: 1,
  exchange: { ref: 'E2000000002', description: 'Chaussures pointure 41' },
};

describe('DS-03 §5.1, DS-04 §5 : étiquettes d’un lot de bordereaux', () => {
  it('DS-01 §2 : un envoi d’un seul carton donne une étiquette S… sans sous-référence', () => {
    expect(labelSlots([single])).toEqual([
      { kind: 'PARCEL', parcelIndex: 0, ref: 'S4568765437', carton: { index: 1, total: 1 } },
    ]);
  });

  it('DS-04 §5.2 : trois cartons donnent trois étiquettes S…-1/3, 2/3, 3/3', () => {
    expect(labelSlots([triple]).map((slot) => slot.ref)).toEqual([
      'S1000000001-1/3',
      'S1000000001-2/3',
      'S1000000001-3/3',
    ]);
  });

  it('DS-10 §5.2 : une Livraison + échange ajoute le talon E… avec l’article à récupérer', () => {
    const slots = labelSlots([withExchange]);
    expect(slots).toHaveLength(2);
    expect(slots[1]).toEqual({
      kind: 'EXCHANGE',
      parcelIndex: 0,
      ref: 'E2000000002',
      parcelRef: 'S2000000002',
      description: 'Chaussures pointure 41',
    });
  });

  it('garde l’ordre de la demande, colis par colis', () => {
    const slots = labelSlots([withExchange, single, triple]);
    expect(slots.map((slot) => slot.parcelIndex)).toEqual([0, 0, 1, 2, 2, 2]);
  });

  it('compte les étiquettes sans les construire', () => {
    expect(
      labelCount([
        { cartonsCount: 1, hasExchange: true },
        { cartonsCount: 1, hasExchange: false },
        { cartonsCount: 3, hasExchange: false },
      ]),
    ).toBe(6);
  });
});

describe('OP-09 (décision n° 117) : pages A4, A4 éco 2 et 4 par page', () => {
  it('A4 standard : une étiquette par page', () => {
    expect(pageCount(7, 'A4')).toBe(7);
  });

  it('A4 éco 2 par page : 7 étiquettes sur 4 pages', () => {
    expect(pageCount(7, 'A4_ECO_2')).toBe(4);
  });

  it('A4 éco 4 par page : 7 étiquettes sur 2 pages, la dernière incomplète', () => {
    expect(pageCount(7, 'A4_ECO_4')).toBe(2);
    expect(paginate([1, 2, 3, 4, 5, 6, 7], 'A4_ECO_4')).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7],
    ]);
  });
});

describe('DS-06 §7.1 : contenu du QR Code', () => {
  it('porte la référence, le COD en millimes, le téléphone et le service, versionné DPX1', () => {
    expect(
      labelQrPayload({
        ref: 'S4568765437-2/3',
        codMillimes: 125_500n,
        phone1: '22123456',
        service: 'DELIVERY',
      }),
    ).toBe('DPX1|S4568765437-2/3|125500|22123456|DELIVERY');
  });
});
