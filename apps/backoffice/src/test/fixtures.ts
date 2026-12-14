import type { AdminUser, Me, PermissionFeature, PermissionMap, Role } from '@droppex/api-client';

export const BRANCH_SOUSSE = '0b6c8d2e-1f3a-4b5c-8d9e-0a1b2c3d4e5f';

/** Profil (`GET /me`) d'un membre du personnel ; droits et périmètre à préciser par test */
export function makeMe(overrides: Partial<Me> & { permissions?: PermissionMap } = {}): Me {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    audience: 'STAFF',
    displayName: 'Amira Ben Salah',
    email: 'amira@droppex.com',
    phone: null,
    locale: 'fr',
    mfaRequired: false,
    passwordPolicy: { minLength: 12, recommendedLength: 12, weakAllowed: false },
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
