import type {
  Account,
  AdminUser,
  Me,
  PermissionFeature,
  PermissionMap,
  Role,
} from '@droppex/api-client';

export const BRANCH_SOUSSE = '0b6c8d2e-1f3a-4b5c-8d9e-0a1b2c3d4e5f';

/** Profil (`GET /me`) d'un membre du personnel ; droits et périmètre à préciser par test */
export function makeMe(overrides: Partial<Me> & { permissions?: PermissionMap } = {}): Me {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    audience: 'STAFF',
    account: null,
    displayName: 'Amira Ben Salah',
    email: 'amira@droppex.com',
    phone: null,
    locale: 'fr',
    mfaRequired: false,
    passwordPolicy: { minLength: 8, recommendedLength: 8, weakAllowed: false },
    // Décision n° 101 : verrouillage de l'écran désactivé par défaut
    screenLock: { enabled: false, idleMinutes: null, locked: false },
    roles: [{ id: 'r-admin', name: 'Administrateur', code: 'ADMIN' }],
    permissions: {},
    scope: {
      global: true,
      branchIds: [],
      accountIds: [],
      subAccountIds: [],
      officeIds: [],
      warehouseIds: [],
    },
    ...overrides,
  } as Me;
}

export const CATALOGUE: PermissionFeature[] = [
  { key: 'access', description: 'DAT §10 : Access Management' },
  { key: 'geo.referential', description: 'DAT §8 : référentiel' },
  { key: 'ops.circuits', description: 'DS-08 §5.1 : circuits' },
  { key: 'ops.dock', description: 'DS-08 §1 : réception quai' },
];

export function makeRole(overrides: Partial<Role> = {}): Role {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Agent Dispatch',
    code: null,
    audience: 'STAFF',
    isSystem: false,
    mfaRequired: false,
    scopeKind: 'SINGLE_BRANCH',
    holders: 0,
    permissions: { 'ops.circuits': 'WRITE' },
    version: 3,
    ...overrides,
  };
}

export function makeUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    audience: 'STAFF',
    displayName: 'Karim Trabelsi',
    email: 'karim@droppex.com',
    phone: null,
    locale: 'fr',
    status: 'ACTIVE',
    mfaEnabled: false,
    weakPasswordAllowed: false,
    roles: [],
    scopes: [{ scopeType: 'GLOBAL', scopeId: null }],
    permissions: {},
    lastLoginAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    version: 1,
    ...overrides,
  } as AdminUser;
}

export const GOVERNORATE_TUNIS = '44444444-4444-4444-8444-444444444441';
export const DELEGATION_BAB_BHAR = '44444444-4444-4444-8444-444444444442';

/** Compte client (`GET /accounts/{id}`) d'une personne physique, avec une image de CIN */
export function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    offer: 'LITE',
    status: 'ACTIVE',
    branchId: BRANCH_SOUSSE,
    salesRep: null,
    ownerName: 'Amira Ben Salah',
    businessName: 'Boutique Amira',
    legalName: null,
    fiscalType: 'INDIVIDUAL',
    cin: '01234567',
    birthDate: '1990-05-01',
    rne: null,
    patente: null,
    clientType: 'E_COMMERCE',
    productNature: null,
    billingMode: 'DIRECT',
    prepaidBalance: null,
    deliveryCostMillimes: 7_000,
    returnCostMillimes: 4_000,
    mediumSupplementMillimes: 3_000,
    largeSupplementMillimes: 6_000,
    payoutMethod: 'CASH',
    rib: null,
    phone1: '+21698450123',
    phone2: null,
    email: 'amira@example.tn',
    governorateId: GOVERNORATE_TUNIS,
    delegationId: DELEGATION_BAB_BHAR,
    postalCode: null,
    address: 'Rue de Marseille 12',
    socialLinks: [],
    note: null,
    pickupAddresses: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        label: null,
        address: 'Rue de Marseille 12',
        delegationId: DELEGATION_BAB_BHAR,
        governorateId: GOVERNORATE_TUNIS,
        version: 1,
      },
    ],
    documents: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        kind: 'CIN',
        mime: 'image/png',
        size: 2048,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ],
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    version: 1,
    ...overrides,
  };
}
