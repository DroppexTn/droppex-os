// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// DAT §10, §19 : chaque route protégée × chaque rôle livré, résultat attendu calculé depuis la matrice.
import { randomUUID } from 'node:crypto';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  declaredPermissions,
  REQUIRED_PERMISSION,
  type RequiredPermission,
} from '../src/core/auth/decorators.js';
import { satisfies } from '../src/core/auth/permission-level.js';
import { TokenService } from '../src/core/auth/token.service.js';
import { FilesService } from '../src/core/files/files.service.js';
import { FEATURE_KEYS } from '../src/modules/identity/public/permissions.js';
import { SYSTEM_ROLES, type SystemRole } from '../src/modules/identity/public/system-roles.js';
import {
  accountBody,
  call,
  fileForm,
  testImage,
  uploadDocument,
  uploadImage,
  createBranch,
  createUser,
  resetData,
  startApi,
  type TestApi,
} from './helpers.js';

interface Context {
  branchA: string;
  freshCircuit(): Promise<{ id: string; version: number }>;
  delegation(): Promise<{ id: string; version: number; name: string }>;
  /** Compte cible neuf (Chef Dépôt de l'agence A), jamais celui qui appelle */
  freshUser(): Promise<{ id: string; version: number }>;
  /** Rôle personnalisé neuf, sans titulaire */
  freshRole(): Promise<{ id: string; version: number }>;
  /** Compte client neuf de l'agence A, avec son propriétaire et deux images de CIN (Super Admin) */
  freshAccount(): Promise<{ id: string; version: number; documentIds: string[] }>;
  /** Corps valide de création d'un compte client de l'agence A, image envoyée par `token` */
  accountBody(token: string): Promise<Record<string, unknown>>;
  /** Fichier envoyé par `token` ; identifiant inconnu si ce rôle ne peut pas envoyer (403 attendu) */
  fileFor(token: string): Promise<string>;
  /** Compte client Pro de l'agence A, suivi par le Commercial, auquel les appelants marchands sont rattachés */
  proAccount: { id: string };
  /** Boutique neuve du compte Pro, avec un logo (Super Admin, depuis la fiche) */
  freshSubAccount(): Promise<{ id: string; version: number }>;
  /** Collaborateur neuf du compte Pro (Confirmateur, écrit directement), jamais celui qui appelle */
  freshTeamMember(): Promise<{ id: string; version: number }>;
  /** Profil Confirmateur (rôle livré) */
  confirmateurRoleId: string;
  /** Corps valide de `POST /parcels` (DS-03 §4.2, sans champ Pro) */
  parcelBody(): Promise<Record<string, unknown>>;
  /** Brouillon EXCR neuf du compte Pro (créé par le gérant) */
  freshParcel(): Promise<{ id: string; ref: string; version: number }>;
  /**
   * Lot de bordereaux du compte Pro demandé par `userId` (un lot ne se lit que par son demandeur),
   * écrit directement ; `ready` : avec son PDF (le rendu par le worker est testé par labels.int-spec)
   */
  freshLabelBatch(userId: string, ready: boolean): Promise<{ id: string }>;
}

interface RouteCase {
  method: string;
  /** Chemin tel que déclaré dans le contrôleur (contrôle de couverture) */
  route: string;
  /**
   * Route du portail marchand : le compte est celui du périmètre `ACCOUNT` de l'appelant (DAT §10).
   * Un rôle d'un autre public qui détient le droit (Super Admin) reçoit donc `404 ACCOUNT_NOT_FOUND`.
   */
  merchantOnly?: boolean;
  /** `caller.token` : jeton du rôle testé (fichiers envoyés par lui-même) ; `caller.userId` : son compte */
  request(
    context: Context,
    caller: { token: string; userId: string },
  ): Promise<{ path: string; body?: unknown; headers?: Record<string, string> }>;
}

const code = () => `T-${randomUUID().slice(0, 8).toUpperCase()}`;
/** Code d'agence : nom complet en MAJUSCULES et tiret bas (décision n° 44) */
const branchCode = () => `T_${randomUUID().slice(0, 8).toUpperCase()}`;

/** Toutes les routes protégées par `@Permission` ; le test échoue si une route manque ici. */
const ROUTES: RouteCase[] = [
  {
    method: 'GET',
    route: 'circuits',
    request: async (c) => ({ path: `/circuits?branchId=${c.branchA}` }),
  },
  {
    method: 'GET',
    route: 'circuits/:id',
    request: async (c) => ({ path: `/circuits/${(await c.freshCircuit()).id}` }),
  },
  {
    method: 'POST',
    route: 'circuits',
    request: async (c) => ({
      path: '/circuits',
      body: { branchId: c.branchA, code: code(), name: 'Circuit test', zone: 'A' },
    }),
  },
  {
    method: 'PATCH',
    route: 'circuits/:id',
    request: async (c) => {
      const circuit = await c.freshCircuit();
      return {
        path: `/circuits/${circuit.id}`,
        body: { version: circuit.version, name: 'Renommé' },
      };
    },
  },
  {
    method: 'PUT',
    route: 'circuits/:id/open-days',
    request: async (c) => {
      const circuit = await c.freshCircuit();
      return {
        path: `/circuits/${circuit.id}/open-days`,
        body: { version: circuit.version, weekdays: [2, 4] },
      };
    },
  },
  {
    method: 'GET',
    route: 'circuits/:id/delegations',
    request: async (c) => ({ path: `/circuits/${(await c.freshCircuit()).id}/delegations` }),
  },
  {
    method: 'PUT',
    route: 'circuits/:id/delegations',
    request: async (c) => {
      const circuit = await c.freshCircuit();
      return {
        path: `/circuits/${circuit.id}/delegations`,
        body: { version: circuit.version, delegationIds: [] },
      };
    },
  },
  {
    method: 'PUT',
    route: 'geo/delegations/:id/circuit',
    request: async (c) => {
      const delegation = await c.delegation();
      return {
        path: `/geo/delegations/${delegation.id}/circuit`,
        body: { version: delegation.version, circuitId: null },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'circuits/:id',
    request: async (c) => {
      const circuit = await c.freshCircuit();
      return { path: `/circuits/${circuit.id}?version=${circuit.version}` };
    },
  },
  {
    method: 'POST',
    route: 'branches',
    request: async () => ({
      path: '/branches',
      body: { code: branchCode(), name: 'Agence test', kind: 'AGENCY' },
    }),
  },
  {
    method: 'PATCH',
    route: 'branches/:id',
    request: async (c) => {
      const branch = await api.prisma.branch.findUniqueOrThrow({ where: { id: c.branchA } });
      return {
        path: `/branches/${branch.id}`,
        body: { version: branch.version, address: 'Adresse test' },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'branches/:id',
    request: async () => {
      // Agence neuve, sans circuit ni compte : seule la permission décide (décision n° 68)
      const branch = await api.prisma.branch.create({
        data: { code: branchCode(), name: 'Agence à supprimer', kind: 'AGENCY' },
      });
      return { path: `/branches/${branch.id}?version=${branch.version}` };
    },
  },
  {
    method: 'PATCH',
    route: 'geo/governorates/:code',
    request: async () => {
      // Même nom : rien ne change hormis la version
      const governorate = await api.prisma.governorate.findUniqueOrThrow({
        where: { code: 'SFAX' },
      });
      return {
        path: '/geo/governorates/SFAX',
        body: { version: governorate.version, name: governorate.name },
      };
    },
  },
  {
    method: 'PATCH',
    route: 'geo/delegations/:id',
    request: async (c) => {
      const delegation = await c.delegation();
      return {
        path: `/geo/delegations/${delegation.id}`,
        // Même nom : rien ne change hormis la version
        body: { version: delegation.version, name: delegation.name },
      };
    },
  },
  // Administration des accès (décision n° 50)
  {
    method: 'GET',
    route: 'admin/permissions',
    request: async () => ({ path: '/admin/permissions' }),
  },
  {
    method: 'GET',
    route: 'admin/password-policy',
    request: async () => ({ path: '/admin/password-policy' }),
  },
  { method: 'GET', route: 'admin/roles', request: async () => ({ path: '/admin/roles' }) },
  {
    method: 'GET',
    route: 'admin/roles/:id',
    request: async (c) => ({ path: `/admin/roles/${(await c.freshRole()).id}` }),
  },
  {
    method: 'POST',
    route: 'admin/roles',
    request: async () => ({
      path: '/admin/roles',
      body: { name: `Rôle ${code()}`, audience: 'STAFF', permissions: { 'ops.dock': 'READ' } },
    }),
  },
  {
    method: 'PATCH',
    route: 'admin/roles/:id',
    request: async (c) => {
      const role = await c.freshRole();
      return {
        path: `/admin/roles/${role.id}`,
        body: { version: role.version, permissions: { 'ops.sorting': 'WRITE' } },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'admin/roles/:id',
    request: async (c) => {
      const role = await c.freshRole();
      return { path: `/admin/roles/${role.id}?version=${role.version}` };
    },
  },
  { method: 'GET', route: 'admin/users', request: async () => ({ path: '/admin/users' }) },
  {
    method: 'GET',
    route: 'admin/users/:id',
    request: async (c) => ({ path: `/admin/users/${(await c.freshUser()).id}` }),
  },
  {
    method: 'POST',
    route: 'admin/users',
    request: async (c) => {
      const roles = await api.prisma.role.findUniqueOrThrow({ where: { code: 'MAGASINIER' } });
      return {
        path: '/admin/users',
        body: {
          audience: 'STAFF',
          displayName: 'Compte créé',
          email: `matrix-${randomUUID()}@droppex.test`,
          credentialsDelivery: 'COPY',
          roleIds: [roles.id],
          scopes: [{ scopeType: 'BRANCH', scopeId: c.branchA }],
        },
      };
    },
  },
  {
    method: 'PATCH',
    route: 'admin/users/:id',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}`,
        body: { version: user.version, displayName: 'Renommé' },
      };
    },
  },
  {
    method: 'PUT',
    route: 'admin/users/:id/roles',
    request: async (c) => {
      const user = await c.freshUser();
      const role = await api.prisma.role.findUniqueOrThrow({ where: { code: 'MAGASINIER' } });
      return {
        path: `/admin/users/${user.id}/roles`,
        body: { version: user.version, roleIds: [role.id] },
      };
    },
  },
  {
    method: 'PUT',
    route: 'admin/users/:id/scopes',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}/scopes`,
        body: { version: user.version, scopes: [{ scopeType: 'BRANCH', scopeId: c.branchA }] },
      };
    },
  },
  {
    method: 'PUT',
    route: 'admin/users/:id/mfa',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}/mfa`,
        body: { version: user.version, mfaEnabled: true },
      };
    },
  },
  {
    method: 'PUT',
    route: 'admin/users/:id/weak-password',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}/weak-password`,
        body: { version: user.version, weakPasswordAllowed: true },
      };
    },
  },
  {
    method: 'POST',
    route: 'admin/users/:id/password',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}/password`,
        body: { version: user.version, password: 'Une autre phrase de passe 2027' },
      };
    },
  },
  {
    method: 'POST',
    route: 'admin/users/:id/disable',
    request: async (c) => {
      const user = await c.freshUser();
      return { path: `/admin/users/${user.id}/disable`, body: { version: user.version } };
    },
  },
  {
    method: 'POST',
    route: 'admin/users/:id/enable',
    request: async (c) => {
      const user = await c.freshUser();
      return { path: `/admin/users/${user.id}/enable`, body: { version: user.version } };
    },
  },
  {
    method: 'POST',
    route: 'admin/users/:id/sessions/revoke',
    request: async (c) => ({ path: `/admin/users/${(await c.freshUser()).id}/sessions/revoke` }),
  },
  {
    method: 'POST',
    route: 'admin/users/:id/credentials',
    request: async (c) => {
      const user = await c.freshUser();
      return {
        path: `/admin/users/${user.id}/credentials`,
        body: { version: user.version, delivery: 'COPY' },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'admin/users/:id',
    request: async (c) => {
      const user = await c.freshUser();
      return { path: `/admin/users/${user.id}?version=${user.version}` };
    },
  },
  {
    method: 'GET',
    route: 'accounts',
    request: () => Promise.resolve({ path: '/accounts' }),
  },
  {
    method: 'GET',
    route: 'accounts/sales-reps',
    request: () => Promise.resolve({ path: '/accounts/sales-reps' }),
  },
  {
    method: 'GET',
    route: 'accounts/defaults',
    request: () => Promise.resolve({ path: '/accounts/defaults' }),
  },
  {
    method: 'GET',
    route: 'accounts/:id',
    request: async (c) => ({ path: `/accounts/${(await c.freshAccount()).id}` }),
  },
  {
    method: 'POST',
    route: 'accounts',
    request: async (c, caller) => ({ path: '/accounts', body: await c.accountBody(caller.token) }),
  },
  {
    method: 'PATCH',
    route: 'accounts/:id',
    request: async (c) => {
      const account = await c.freshAccount();
      return {
        path: `/accounts/${account.id}`,
        body: { version: account.version, note: 'Note de test' },
      };
    },
  },
  {
    method: 'PUT',
    route: 'accounts/:id/pickup-address',
    request: async (c) => {
      const account = await c.freshAccount();
      const delegation = await c.delegation();
      return {
        path: `/accounts/${account.id}/pickup-address`,
        body: {
          version: account.version,
          address: 'Nouvelle adresse',
          delegationId: delegation.id,
        },
      };
    },
  },
  {
    method: 'POST',
    route: 'accounts/files',
    request: async () => ({ path: '/accounts/files', body: fileForm(await testImage()) }),
  },
  {
    method: 'POST',
    route: 'accounts/:id/documents',
    request: async (c, caller) => {
      const account = await c.freshAccount();
      return {
        path: `/accounts/${account.id}/documents`,
        body: {
          version: account.version,
          documents: [{ kind: 'PATENTE_RNE', fileId: await c.fileFor(caller.token) }],
        },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'accounts/:id/documents/:documentId',
    request: async (c) => {
      const account = await c.freshAccount();
      return {
        path: `/accounts/${account.id}/documents/${account.documentIds[0]}?version=${account.version}`,
      };
    },
  },
  {
    method: 'GET',
    route: 'accounts/:id/documents/:documentId/content',
    request: async (c) => {
      const account = await c.freshAccount();
      return { path: `/accounts/${account.id}/documents/${account.documentIds[0]}/content` };
    },
  },
  {
    method: 'POST',
    route: 'accounts/:id/credentials',
    request: async (c) => ({
      path: `/accounts/${(await c.freshAccount()).id}/credentials`,
      body: { delivery: 'COPY' },
    }),
  },
  {
    method: 'PUT',
    route: 'accounts/:id/offer',
    request: async (c) => {
      const account = await c.freshAccount();
      return {
        path: `/accounts/${account.id}/offer`,
        body: { offer: 'PRO', version: account.version },
      };
    },
  },
  {
    method: 'POST',
    route: 'accounts/:id/disable',
    request: async (c) => {
      const account = await c.freshAccount();
      return { path: `/accounts/${account.id}/disable`, body: { version: account.version } };
    },
  },
  {
    method: 'POST',
    route: 'accounts/:id/enable',
    request: async (c) => {
      const account = await c.freshAccount();
      return { path: `/accounts/${account.id}/enable`, body: { version: account.version } };
    },
  },
  {
    method: 'DELETE',
    route: 'accounts/:id',
    request: async (c) => {
      const account = await c.freshAccount();
      return { path: `/accounts/${account.id}?version=${account.version}` };
    },
  },
  // Boutiques (sous-comptes) d'un compte Pro, depuis la fiche du compte (décision n° 104)
  {
    method: 'GET',
    route: 'accounts/:id/sub-accounts',
    request: async (c) => ({ path: `/accounts/${c.proAccount.id}/sub-accounts` }),
  },
  {
    method: 'GET',
    route: 'accounts/:id/sub-accounts/:subId/logo',
    request: async (c) => ({
      path: `/accounts/${c.proAccount.id}/sub-accounts/${(await c.freshSubAccount()).id}/logo`,
    }),
  },
  // Écritures depuis le portail du marchand seulement (DAT §8 `/sub-accounts`, fonction `pro.shops`,
  // décision n° 108 : le personnel lit les boutiques, sans les changer)
  {
    method: 'GET',
    route: 'sub-accounts',
    merchantOnly: true,
    request: async () => ({ path: '/sub-accounts' }),
  },
  {
    method: 'POST',
    route: 'sub-accounts/files',
    merchantOnly: true,
    request: async () => ({ path: '/sub-accounts/files', body: fileForm(await testImage()) }),
  },
  {
    method: 'POST',
    route: 'sub-accounts',
    merchantOnly: true,
    request: async () => ({ path: '/sub-accounts', body: { businessName: `Boutique ${code()}` } }),
  },
  {
    method: 'PATCH',
    route: 'sub-accounts/:id',
    merchantOnly: true,
    request: async (c) => {
      const shop = await c.freshSubAccount();
      return {
        path: `/sub-accounts/${shop.id}`,
        body: { version: shop.version, businessName: `Renommée ${code()}` },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'sub-accounts/:id',
    merchantOnly: true,
    request: async (c) => {
      const shop = await c.freshSubAccount();
      return { path: `/sub-accounts/${shop.id}?version=${shop.version}` };
    },
  },
  {
    method: 'GET',
    route: 'sub-accounts/:id/logo',
    merchantOnly: true,
    request: async (c) => ({ path: `/sub-accounts/${(await c.freshSubAccount()).id}/logo` }),
  },
  // Équipe du compte Pro (DS-04 §3, DAT §8 `/team`, fonction `pro.team`, décision n° 106)
  {
    method: 'GET',
    route: 'accounts/:id/team',
    request: async (c) => ({ path: `/accounts/${c.proAccount.id}/team` }),
  },
  {
    method: 'GET',
    route: 'team/roles',
    merchantOnly: true,
    request: async () => ({ path: '/team/roles' }),
  },
  {
    method: 'GET',
    route: 'team/users',
    merchantOnly: true,
    request: async () => ({ path: '/team/users' }),
  },
  {
    method: 'GET',
    route: 'team/users/:id',
    merchantOnly: true,
    request: async (c) => ({ path: `/team/users/${(await c.freshTeamMember()).id}` }),
  },
  {
    method: 'POST',
    route: 'team/users',
    merchantOnly: true,
    request: async (c) => ({
      path: '/team/users',
      body: {
        displayName: 'Collaborateur test',
        email: `team-${randomUUID()}@droppex.test`,
        credentialsDelivery: 'COPY',
        roleId: c.confirmateurRoleId,
      },
    }),
  },
  {
    method: 'PATCH',
    route: 'team/users/:id',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return {
        path: `/team/users/${member.id}`,
        body: { version: member.version, displayName: 'Renommé' },
      };
    },
  },
  {
    method: 'PUT',
    route: 'team/users/:id/access',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return {
        path: `/team/users/${member.id}/access`,
        body: { version: member.version, roleId: c.confirmateurRoleId, subAccountIds: [] },
      };
    },
  },
  {
    method: 'POST',
    route: 'team/users/:id/credentials',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return {
        path: `/team/users/${member.id}/credentials`,
        body: { version: member.version, delivery: 'COPY' },
      };
    },
  },
  {
    method: 'POST',
    route: 'team/users/:id/disable',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return { path: `/team/users/${member.id}/disable`, body: { version: member.version } };
    },
  },
  {
    method: 'POST',
    route: 'team/users/:id/enable',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return { path: `/team/users/${member.id}/enable`, body: { version: member.version } };
    },
  },
  {
    method: 'DELETE',
    route: 'team/users/:id',
    merchantOnly: true,
    request: async (c) => {
      const member = await c.freshTeamMember();
      return { path: `/team/users/${member.id}?version=${member.version}` };
    },
  },
  // Colis du marchand (DS-03 §4 et §5, DAT §8 `/parcels`, fonction `parcels`, décision n° 110)
  {
    method: 'GET',
    route: 'parcels',
    merchantOnly: true,
    request: async () => ({ path: '/parcels' }),
  },
  {
    method: 'GET',
    route: 'parcels/form-data',
    merchantOnly: true,
    request: async () => ({ path: '/parcels/form-data' }),
  },
  {
    method: 'GET',
    route: 'parcels/:ref',
    merchantOnly: true,
    request: async (c) => ({ path: `/parcels/${(await c.freshParcel()).ref}` }),
  },
  {
    method: 'GET',
    route: 'parcels/:ref/timeline',
    merchantOnly: true,
    request: async (c) => ({ path: `/parcels/${(await c.freshParcel()).ref}/timeline` }),
  },
  {
    method: 'POST',
    route: 'parcels',
    merchantOnly: true,
    request: async (c) => ({
      path: '/parcels',
      body: await c.parcelBody(),
      // Clé anti-doublon exigée (`@Idempotent({ required: true })`), une par tentative
      headers: { 'idempotency-key': randomUUID() },
    }),
  },
  {
    method: 'PATCH',
    route: 'parcels/:ref',
    merchantOnly: true,
    request: async (c) => {
      const parcel = await c.freshParcel();
      return {
        path: `/parcels/${parcel.ref}`,
        body: { version: parcel.version, remark: 'Matrice' },
      };
    },
  },
  {
    method: 'DELETE',
    route: 'parcels/:ref',
    merchantOnly: true,
    request: async (c) => {
      const parcel = await c.freshParcel();
      return { path: `/parcels/${parcel.ref}?version=${parcel.version}` };
    },
  },
  {
    method: 'POST',
    route: 'parcels/smart-paste',
    merchantOnly: true,
    request: async () => ({
      path: '/parcels/smart-paste',
      body: { text: 'Ahmed Ben Ali 98123456 Tunis' },
    }),
  },
  {
    method: 'GET',
    route: 'recipients/:phone',
    merchantOnly: true,
    request: async () => ({ path: '/recipients/98123456' }),
  },
  // Bordereaux (DAT §8 `POST /labels`, fonction `labels`, DS-04 §3.1 ligne 4, décision n° 120)
  {
    method: 'POST',
    route: 'labels',
    merchantOnly: true,
    request: async (c) => ({
      path: '/labels',
      body: { parcelIds: [(await c.freshParcel()).id], format: 'A4' },
      headers: { 'idempotency-key': randomUUID() },
    }),
  },
  {
    method: 'GET',
    route: 'labels/:id',
    merchantOnly: true,
    request: async (c, caller) => ({
      path: `/labels/${(await c.freshLabelBatch(caller.userId, false)).id}`,
    }),
  },
  {
    method: 'GET',
    route: 'labels/:id/pdf',
    merchantOnly: true,
    request: async (c, caller) => ({
      path: `/labels/${(await c.freshLabelBatch(caller.userId, true)).id}/pdf`,
    }),
  },
];

let api: TestApi;
let context: Context;
const tokens = new Map<string, string>();
const userIds = new Map<string, string>();

/** Les routes protégées déclarées dans l'application, avec leur droit. */
function protectedRoutes(): { method: string; route: string; permission: RequiredPermission }[] {
  const discovery = api.app.get(DiscoveryService);
  const reflector = api.app.get(Reflector);
  const routes: { method: string; route: string; permission: RequiredPermission }[] = [];
  for (const wrapper of discovery.getControllers()) {
    const instance = wrapper.instance as Record<string, unknown> | undefined;
    if (!instance || !wrapper.metatype) continue;
    const base = (Reflect.getMetadata(PATH_METADATA, wrapper.metatype) as string | undefined) ?? '';
    const prototype = Object.getPrototypeOf(instance) as Record<
      string,
      (...args: unknown[]) => unknown
    >;
    for (const name of Object.getOwnPropertyNames(prototype)) {
      const handler = prototype[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      const permission = reflector.get<RequiredPermission | undefined>(
        REQUIRED_PERMISSION,
        handler,
      );
      const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      if (!permission || path === undefined) continue;
      const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number];
      routes.push({
        method,
        route: [base, path].filter((p) => p && p !== '/').join('/'),
        permission,
      });
    }
  }
  return routes;
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  const branchA = await createBranch(api, 'T_MATRIX');
  const proAccount = { id: '' };
  const confirmateurRole = await api.prisma.role.findFirstOrThrow({
    where: { code: 'PRO_CONFIRMATEUR' },
  });
  context = {
    branchA,
    proAccount,
    confirmateurRoleId: confirmateurRole.id,
    parcelBody: async () => {
      const delegation = await api.prisma.delegation.findFirstOrThrow({
        where: { archivedAt: null },
        orderBy: { name: 'asc' },
      });
      const goodsType = await api.prisma.goodsType.findFirstOrThrow({ orderBy: { sort: 'asc' } });
      return {
        recipientName: 'Client Matrice',
        phone1: '98123456',
        governorateId: delegation.governorateId,
        delegationId: delegation.id,
        addressNote: '12 rue des tests',
        codMillimes: 50_000,
        size: 'P',
        service: 'DELIVERY',
        goodsTypeId: goodsType.id,
      };
    },
    freshParcel: async () => {
      // Créé par le gérant Pro, seul sûr d'avoir `parcels` en écriture (décision n° 114)
      const response = await call<{ id: string; ref: string; version: number }>(
        api,
        'POST',
        '/parcels',
        {
          token: tokens.get('PRO_GERANT')!,
          body: await context.parcelBody(),
          headers: { 'idempotency-key': randomUUID() },
        },
      );
      if (response.status !== 201) throw new Error(JSON.stringify(response.body));
      return { id: response.body.id, ref: response.body.ref, version: response.body.version };
    },
    freshLabelBatch: async (userId, ready) => {
      const parcel = await context.freshParcel();
      const batch = await api.prisma.labelBatch.create({
        data: {
          accountId: proAccount.id,
          requestedBy: userId,
          format: 'A4',
          parcelIds: [parcel.id],
          labelCount: 1,
        },
      });
      if (!ready) return { id: batch.id };
      const file = await api.app.get(FilesService).storeGenerated({
        buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
        mime: 'application/pdf',
        purpose: 'PARCEL_LABELS',
        createdBy: userId,
        linkedType: 'label_batch',
        linkedId: batch.id,
      });
      await api.prisma.labelBatch.update({
        where: { id: batch.id },
        data: { status: 'READY', fileId: file.id, completedAt: new Date() },
      });
      return { id: batch.id };
    },
    freshTeamMember: async () => {
      const member = await createUser(api, {
        roles: ['PRO_CONFIRMATEUR'],
        audience: 'MERCHANT',
        scope: { accountIds: [proAccount.id] },
      });
      return { id: member.id, version: 1 };
    },
    freshSubAccount: async () => {
      // Seul le gérant crée des boutiques, depuis le portail (décision n° 108)
      const token = tokens.get('PRO_GERANT')!;
      const logoFileId = await uploadImage(api, token, '/sub-accounts/files');
      const response = await call<{ id: string; version: number }>(api, 'POST', '/sub-accounts', {
        token,
        body: { businessName: `Boutique ${code()}`, logoFileId },
      });
      if (response.status !== 201) throw new Error(JSON.stringify(response.body));
      return { id: response.body.id, version: response.body.version };
    },
    freshCircuit: async () => {
      const circuit = await api.prisma.circuit.create({
        data: { branchId: branchA, code: code(), name: 'Circuit', zone: 'B' },
      });
      return { id: circuit.id, version: circuit.version };
    },
    freshUser: async () => {
      const user = await createUser(api, {
        roles: ['CHEF_DEPOT'],
        scope: { branchIds: [branchA] },
      });
      return { id: user.id, version: 1 };
    },
    freshRole: async () => {
      const role = await api.prisma.role.create({
        data: { name: `Rôle ${code()}`, audience: 'STAFF' },
      });
      return { id: role.id, version: role.version };
    },
    accountBody: async (token) =>
      accountBody(
        api,
        branchA,
        {
          documents: [
            { kind: 'CIN', fileId: await uploadDocument(api, token).catch(() => randomUUID()) },
          ],
        },
        // Décision n° 93 : avec Validation, l'appelant se désigne commercial responsable
        token,
      ),
    fileFor: async (token) => uploadDocument(api, token).catch(() => randomUUID()),
    freshAccount: async () => {
      const token = tokens.get('SUPER_ADMIN')!;
      const documents = [
        { kind: 'CIN', fileId: await uploadDocument(api, token) },
        { kind: 'CIN', fileId: await uploadDocument(api, token) },
      ];
      const response = await call<{
        account: { id: string; version: number; documents: { id: string }[] };
      }>(api, 'POST', '/accounts', {
        token,
        // Décision n° 93 : le Commercial de l'agence A en est responsable et peut donc l'ouvrir
        body: await accountBody(api, branchA, { documents, salesRepId: userIds.get('COMMERCIAL') }),
      });
      if (response.status !== 201) throw new Error(JSON.stringify(response.body));
      const { id, version } = response.body.account;
      return { id, version, documentIds: response.body.account.documents.map((d) => d.id) };
    },
    delegation: async () => {
      const delegation = await api.prisma.delegation.findFirstOrThrow({ orderBy: { name: 'asc' } });
      return { id: delegation.id, version: delegation.version, name: delegation.name };
    },
  };
  const tokenService = api.app.get(TokenService);
  const addCaller = async (role: SystemRole) => {
    const global = role.defaultScope === 'GLOBAL';
    const user = await createUser(api, {
      roles: [role.code],
      audience: role.audience,
      // Marchands et équipes Pro : rattachés au compte Pro (périmètre ACCOUNT, DAT §10)
      scope:
        role.audience === 'MERCHANT'
          ? { accountIds: [proAccount.id] }
          : global
            ? { global }
            : { branchIds: [branchA] },
    });
    // Jeton signé directement : la matrice teste les droits, pas la connexion (couverte par auth.int-spec)
    userIds.set(role.code, user.id);
    tokens.set(
      role.code,
      await tokenService.signAccess(
        { userId: user.id, sessionId: randomUUID(), authVersion: 1 },
        600,
      ),
    );
  };
  // D'abord le personnel (le compte Pro demande le Super Admin et le Commercial), puis les marchands
  for (const role of SYSTEM_ROLES.filter((r) => r.audience !== 'MERCHANT')) await addCaller(role);
  const created = await call<{ account: { id: string } }>(api, 'POST', '/accounts', {
    token: tokens.get('SUPER_ADMIN')!,
    body: await accountBody(
      api,
      branchA,
      { offer: 'PRO', salesRepId: userIds.get('COMMERCIAL') },
      tokens.get('SUPER_ADMIN')!,
    ),
  });
  if (created.status !== 201) throw new Error(JSON.stringify(created.body));
  proAccount.id = created.body.account.id;
  for (const role of SYSTEM_ROLES.filter((r) => r.audience === 'MERCHANT')) await addCaller(role);
});

afterAll(async () => {
  await api.close();
});

describe('DAT §10 catalogue des fonctions', () => {
  it('chaque @Permission demande une fonction du catalogue', () => {
    const unknown = [...declaredPermissions].filter(
      (feature) => !(FEATURE_KEYS as string[]).includes(feature),
    );
    expect(unknown).toEqual([]);
  });

  it('chaque route protégée est couverte par ce test', () => {
    const declared = protectedRoutes()
      .map((r) => `${r.method} ${r.route}`)
      .sort();
    const covered = ROUTES.map((r) => `${r.method} ${r.route}`).sort();
    expect(covered).toEqual(declared);
  });

  it('les rôles livrés n’utilisent que des fonctions du catalogue', () => {
    for (const role of SYSTEM_ROLES) {
      for (const feature of Object.keys(role.permissions)) expect(FEATURE_KEYS).toContain(feature);
    }
  });
});

describe('DAT §10 matrice : chaque route × chaque rôle livré', () => {
  const expected = (role: SystemRole, permission: RequiredPermission) =>
    satisfies(
      role.permissions[permission.feature as keyof SystemRole['permissions']],
      permission.level,
    );

  for (const routeCase of ROUTES) {
    for (const role of SYSTEM_ROLES) {
      it(`${routeCase.method} ${routeCase.route} : ${role.code}`, async () => {
        const permission = protectedRoutes().find(
          (r) => r.method === routeCase.method && r.route === routeCase.route,
        )!.permission;
        const { path, body, headers } = await routeCase.request(context, {
          token: tokens.get(role.code)!,
          userId: userIds.get(role.code)!,
        });
        const response = await call(api, routeCase.method, path, {
          token: tokens.get(role.code),
          body,
          headers,
        });
        if (expected(role, permission) && routeCase.merchantOnly && role.audience !== 'MERCHANT') {
          // Droit détenu, mais aucun compte client dans le périmètre : le compte est introuvable
          expect(response.status, JSON.stringify(response.body)).toBe(404);
          expect(response.body).toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
        } else if (expected(role, permission)) {
          expect([200, 201, 202, 204], JSON.stringify(response.body)).toContain(response.status);
        } else {
          expect(response.status).toBe(403);
          expect(response.body).toMatchObject({ code: 'PERMISSION_DENIED' });
        }
      });
    }
  }
});
