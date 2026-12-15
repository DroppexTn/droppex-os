// Test d'intégration : demande les services de développement (`pnpm infra:up`).
import type { INestApplication, INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ApiModule } from '../src/api.module.js';
import {
  REALTIME_AUTHENTICATOR,
  type RealtimeAuthenticator,
} from '../src/core/realtime/realtime-authenticator.js';
import { QUEUES } from '../src/core/jobs/queues.js';
import { RealtimePublisher } from '../src/core/realtime/realtime-publisher.service.js';
import { rooms } from '../src/core/realtime/rooms.js';
import { setupRealtime } from '../src/core/realtime/setup-realtime.js';
import { WorkerModule } from '../src/worker.module.js';

/** Identité de test : le jeton envoyé par le client donne directement ses salles. */
const fakeAuthenticator: RealtimeAuthenticator = {
  authenticate: async (handshake) => {
    const token = (handshake.auth as { token?: string }).token;
    return token ? { rooms: token.split(',') } : null;
  },
};

async function startApi(
  authenticator?: RealtimeAuthenticator,
): Promise<{ app: INestApplication; url: string }> {
  const builder = Test.createTestingModule({ imports: [ApiModule] });
  if (authenticator) builder.overrideProvider(REALTIME_AUTHENTICATOR).useValue(authenticator);
  const app = (await builder.compile()).createNestApplication({ logger: false });
  setupRealtime(app);
  await app.listen(0, '127.0.0.1');
  return { app, url: await app.getUrl() };
}

const clients: Socket[] = [];
function connect(url: string, token?: string): Socket {
  const socket = io(url, {
    transports: ['websocket'],
    auth: token ? { token } : {},
    reconnection: false,
  });
  clients.push(socket);
  return socket;
}
const connected = (socket: Socket) =>
  new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
const nextMessage = (socket: Socket, event: string, timeoutMs = 2_000) =>
  new Promise<unknown>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`aucun message ${event}`)), timeoutMs);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('temps réel (Socket.IO)', () => {
  afterEach(() => {
    for (const socket of clients.splice(0)) socket.disconnect();
  });

  describe('sans authentification', () => {
    let api: { app: INestApplication; url: string };
    beforeAll(async () => {
      api = await startApi();
    });
    afterAll(async () => {
      await api.app.close();
    });

    it('refuse la connexion avec AUTH_REQUIRED', async () => {
      const error = await connected(connect(api.url)).then(
        () => null,
        (e: Error) => e,
      );
      expect(error?.message).toBe('AUTH_REQUIRED');
    });
  });

  describe('avec une identité', () => {
    let api: { app: INestApplication; url: string };
    let worker: INestApplicationContext;
    let publisher: RealtimePublisher;

    beforeAll(async () => {
      api = await startApi(fakeAuthenticator);
      // Le publieur vient d'un autre processus, comme le worker (DAT §9)
      worker = await NestFactory.createApplicationContext(
        WorkerModule.register(Object.values(QUEUES)),
        { logger: false },
      );
      publisher = worker.get(RealtimePublisher);
    });
    afterAll(async () => {
      await worker.close();
      await api.app.close();
    });

    it('livre un message à la salle de l’utilisateur, et seulement à elle', async () => {
      const alice = connect(api.url, rooms.user('1'));
      const bob = connect(api.url, rooms.user('2'));
      await Promise.all([connected(alice), connected(bob)]);
      let bobReceived = false;
      bob.on('test.ping', () => (bobReceived = true));

      const message = nextMessage(alice, 'test.ping');
      publisher.emit(rooms.user('1'), 'test.ping', { id: 'x' });

      expect(await message).toEqual({ id: 'x' });
      await pause(200);
      expect(bobReceived).toBe(false);
    });

    it('le client ne peut pas choisir sa salle', async () => {
      const client = connect(api.url, rooms.user('3'));
      await connected(client);
      client.emit('join', rooms.branch('1'));
      await pause(200);

      const message = nextMessage(client, 'test.ping', 500);
      publisher.emit(rooms.branch('1'), 'test.ping', { id: 'y' });
      await expect(message).rejects.toThrow('aucun message');
    });
  });
});
