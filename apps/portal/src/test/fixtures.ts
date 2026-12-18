import type { Me } from '@droppex/api-client';

export const ACCOUNT_ID = '55555555-5555-4555-8555-555555555555';

/** Profil (`GET /me`) du propriétaire d'un compte client Lite (décisions n° 70, 71) */
export function makeMe(overrides: Partial<Me> = {}): Me {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    audience: 'MERCHANT',
    account: { id: ACCOUNT_ID, businessName: 'Boutique Amira', offer: 'LITE' },
    displayName: 'Amira Ben Salah',
    email: 'amira@example.tn',
    phone: '+21698450123',
    locale: 'fr',
    mfaRequired: false,
    passwordPolicy: { minLength: 8, recommendedLength: 8, weakAllowed: false },
    // Décision n° 101 : verrouillage de l'écran désactivé par défaut
    screenLock: { enabled: false, idleMinutes: null, locked: false },
    roles: [{ code: 'MARCHAND_LITE', name: 'Marchand Lite' }],
    permissions: {},
    scope: {
      global: false,
      branchIds: [],
      accountIds: [ACCOUNT_ID],
      subAccountIds: [],
      officeIds: [],
      warehouseIds: [],
    },
    ...overrides,
  } as Me;
}
