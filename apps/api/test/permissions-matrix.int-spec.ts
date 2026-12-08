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
import { FEATURE_KEYS } from '../src/modules/identity/public/permissions.js';
import { SYSTEM_ROLES, type SystemRole } from '../src/modules/identity/public/system-roles.js';
import { call, createBranch, createUser, resetData, startApi, type TestApi } from './helpers.js';

interface Context {
  branchA: string;
  freshCircuit(): Promise<{ id: string; version: number }>;
  delegation(): Promise<{ id: string; version: number }>;
}

interface RouteCase {
  method: string;
  /** Chemin tel que déclaré dans le contrôleur (contrôle de couverture) */
  route: string;
  request(context: Context): Promise<{ path: string; body?: unknown }>;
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
    method: 'POST',
    route: 'circuits/:id/archive',
    request: async (c) => {
      const circuit = await c.freshCircuit();
      return { path: `/circuits/${circuit.id}/archive`, body: { version: circuit.version } };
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
    method: 'PATCH',
    route: 'geo/delegations/:id',
    request: async (c) => {
      const delegation = await c.delegation();
      return {
        path: `/geo/delegations/${delegation.id}`,
        body: { version: delegation.version, branchId: c.branchA },
      };
    },
  },
];

let api: TestApi;
let context: Context;
const tokens = new Map<string, string>();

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
  context = {
    branchA,
    freshCircuit: async () => {
      const circuit = await api.prisma.circuit.create({
        data: { branchId: branchA, code: code(), name: 'Circuit', zone: 'B' },
      });
      return { id: circuit.id, version: circuit.version };
    },
    delegation: async () => {
      const delegation = await api.prisma.delegation.findFirstOrThrow({ orderBy: { name: 'asc' } });
      return { id: delegation.id, version: delegation.version };
    },
  };
  const tokenService = api.app.get(TokenService);
  for (const role of SYSTEM_ROLES) {
    const global = role.defaultScope === 'GLOBAL';
    const user = await createUser(api, {
      roles: [role.code],
      scope: global ? { global } : { branchIds: [branchA] },
    });
    // Jeton signé directement : la matrice teste les droits, pas la connexion (couverte par auth.int-spec)
    tokens.set(
      role.code,
      await tokenService.signAccess(
        { userId: user.id, sessionId: randomUUID(), authVersion: 1 },
        600,
      ),
    );
  }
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
        const { path, body } = await routeCase.request(context);
        const response = await call(api, routeCase.method, path, {
          token: tokens.get(role.code),
          body,
        });
        if (expected(role, permission)) {
          expect([200, 201], JSON.stringify(response.body)).toContain(response.status);
        } else {
          expect(response.status).toBe(403);
          expect(response.body).toMatchObject({ code: 'PERMISSION_DENIED' });
        }
      });
    }
  }
});
