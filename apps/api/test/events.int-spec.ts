// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Outbox et distribution des événements (DAT §9, règle d'or n° 4), jusqu'à l'écran.
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import { EventDispatcher } from '../src/core/events/event-dispatcher.js';
import { OutboxRelay } from '../src/core/events/outbox-relay.js';
import { QUEUES } from '../src/core/jobs/queues.js';
import { ACCOUNT_EVENTS } from '../src/modules/accounts/public/events.js';
import { WorkerModule } from '../src/worker.module.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  resetData,
  startApi,
  type TestApi,
} from './helpers.js';

let api: TestApi;
let branchA: string;
let commercialAId: string;
let superAdmin: string;
let commercialA: string;

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

async function createAccount(overrides: Record<string, unknown> = {}) {
  return call<{ account: { id: string; version: number } }>(api, 'POST', '/accounts', {
    token: superAdmin,
    body: await accountBody(api, branchA, { salesRepId: commercialAId, ...overrides }, superAdmin),
  });
}

/** Attend qu'une condition devienne vraie (le worker travaille en arrière-plan). */
async function waitFor<T>(read: () => Promise<T>, ok: (value: T) => boolean, ms = 8_000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (ok(value)) return value;
    if (Date.now() > end) throw new Error(`Condition non atteinte : ${JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const outboxOf = (aggregateId: string) =>
  api.prisma.outboxEvent.findMany({ where: { aggregateId }, orderBy: { id: 'asc' } });

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  branchA = await createBranch(api, 'T_EVENTS_A');
  superAdmin = await tokenFor(
    (await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false }))
      .id,
  );
  commercialAId = (
    await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchA] } })
  ).id;
  commercialA = await tokenFor(commercialAId);
});

afterAll(async () => {
  await api.close();
});

describe('publication dans la transaction de l’action (règle d’or n° 4)', () => {
  it('une action validée écrit son événement, avec auteur, corrélation et périmètre', async () => {
    const created = await createAccount();
    expect(created.status).toBe(201);
    const { id, version } = created.body.account;

    const [event] = await outboxOf(id);
    expect(event).toMatchObject({
      eventType: ACCOUNT_EVENTS.created,
      eventVersion: 1,
      aggregateType: 'account',
      aggregateVersion: version,
      branchId: branchA,
      accountId: id,
      publishedAt: null,
      payload: { accountId: id, branchId: branchA, salesRepId: commercialAId },
    });
    expect(event!.actorUserId).not.toBeNull();
    expect(event!.correlationId).toMatch(/^[0-9a-f-]{36}$/);
    // Identifiants seulement, jamais de donnée personnelle (DAT §11)
    expect(Object.keys(event!.payload as object).sort()).toEqual([
      'accountId',
      'branchId',
      'salesRepId',
    ]);
  });

  it('une action annulée n’écrit aucun événement', async () => {
    const before = await api.prisma.outboxEvent.count();
    // E-mail des accès en panne : toute la création est annulée (décisions n° 61 et 70)
    api.mailbox.failing = true;
    const failed = await createAccount({ credentialsDelivery: 'EMAIL' });
    api.mailbox.clear();
    expect(failed.status).toBe(503);
    expect(await api.prisma.outboxEvent.count()).toBe(before);
  });

  it('changer de commercial garde l’ancien dans le contenu, pour le prévenir aussi', async () => {
    const { id, version } = (await createAccount()).body.account;
    const other = await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branchA] } });
    const patched = await call(api, 'PATCH', `/accounts/${id}`, {
      token: superAdmin,
      body: { version, salesRepId: other.id },
    });
    expect(patched.status).toBe(200);
    const events = await outboxOf(id);
    expect(events.at(-1)).toMatchObject({
      eventType: ACCOUNT_EVENTS.updated,
      payload: {
        salesRepId: other.id,
        previous: { branchId: branchA, salesRepId: commercialAId },
      },
    });
  });
});

describe('distribution par le worker critique (DAT §9)', () => {
  let worker: INestApplicationContext;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    worker = await NestFactory.createApplicationContext(WorkerModule.register([QUEUES.events]), {
      logger: false,
    });
  });

  afterAll(async () => {
    for (const socket of sockets) socket.disconnect();
    await worker.close();
  });

  function connect(token: string): Promise<Socket> {
    const socket = io(api.origin, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  it('un compte créé arrive à l’écran du commercial, puis l’événement est marqué publié et traité', async () => {
    const screen = await connect(commercialA);
    const received: unknown[] = [];
    screen.on('accounts.account.changed', (message: unknown) => received.push(message));

    const { id, version } = (await createAccount()).body.account;

    await waitFor(
      async () => received,
      (messages) => messages.some((m) => (m as { id: string }).id === id),
    );
    expect(received).toContainEqual({ id, version });
    const [event] = await waitFor(
      () => outboxOf(id),
      (rows) => rows[0]?.publishedAt != null,
    );
    expect(
      await api.prisma.processedEvent.findUnique({
        where: { consumer_eventId: { consumer: 'accounts.realtime', eventId: event!.id } },
      }),
    ).not.toBeNull();
  });

  it('un événement reçu deux fois n’est traité qu’une fois', async () => {
    const { id } = (await createAccount()).body.account;
    const [event] = await waitFor(
      () => outboxOf(id),
      (rows) => rows.length > 0,
    );
    const job = { eventId: event!.id, consumer: 'accounts.realtime', type: event!.eventType };
    const dispatcher = worker.get(EventDispatcher);
    // Le worker l'a peut-être déjà traité : un seul des appels (au plus) le traite
    const results = [await dispatcher.dispatch(job), await dispatcher.dispatch(job)];
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(1);
    expect(results[1]).toBe(false);
    expect(await api.prisma.processedEvent.count({ where: { eventId: event!.id } })).toBe(1);
  });

  it('deux relais en même temps ne publient jamais deux fois le même événement', async () => {
    // Rien d'autre en attente : les deux passages ne voient que ces 150 événements
    await waitFor(
      () => api.prisma.outboxEvent.count({ where: { publishedAt: null } }),
      (count) => count === 0,
    );
    const ids = Array.from({ length: 150 }, () => randomUUID());
    await api.prisma.outboxEvent.createMany({
      data: ids.map((aggregateId) => ({
        eventType: 'test.relay.checked',
        occurredAt: new Date(),
        aggregateType: 'test',
        aggregateId,
        payload: {},
      })),
    });
    const relay = worker.get(OutboxRelay);
    const [a, b] = await Promise.all([relay.run(), relay.run()]);
    // Le passage planifié du worker peut aussi en prendre : jamais plus que le total
    expect(a + b).toBeLessThanOrEqual(ids.length);
    await waitFor(
      () =>
        api.prisma.outboxEvent.count({ where: { aggregateId: { in: ids }, publishedAt: null } }),
      (count) => count === 0,
    );
  });
});
