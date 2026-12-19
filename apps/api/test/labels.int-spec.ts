// Test d'intégration : demande les services de développement (`pnpm infra:up`) et Chromium
// (installé pour e2e/ : `pnpm --filter @droppex/e2e exec playwright install chromium`).
// Bordereaux PDF (DS-03 §4.2 et §5.1, DS-04 §3.1 ligne 4, §3.2 et §5 ; DAT §4, §8 `POST /labels`,
// §9, §15 ; décisions n° 117 à 120).
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
import { SettingsService } from '../src/core/settings/settings.service.js';
import { QUEUES } from '../src/core/jobs/queues.js';
import { WorkerModule } from '../src/worker.module.js';
import {
  accountBody,
  call,
  createBranch,
  createUser,
  resetData,
  setSetting,
  startApi,
  type TestApi,
} from './helpers.js';

interface Parcel {
  id: string;
  ref: string;
  version: number;
}

interface LabelBatch {
  id: string;
  status: 'PENDING' | 'READY' | 'FAILED';
  format: string;
  parcelCount: number;
  labelCount: number;
  pageCount: number;
  errorCode: string | null;
}

let api: TestApi;
let branch: string;
let superAdmin: string;
let commercialId: string;
let goodsTypeId: string;
let delegation: { id: string; governorateId: string };

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

async function merchant(
  overrides: Record<string, unknown> = {},
): Promise<{ accountId: string; owner: string }> {
  const created = await call<{ account: { id: string; email: string }; password: string }>(
    api,
    'POST',
    '/accounts',
    {
      token: superAdmin,
      body: await accountBody(api, branch, { salesRepId: commercialId, ...overrides }, superAdmin),
    },
  );
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const login = await call<{ accessToken: string }>(api, 'POST', '/auth/login', {
    body: { identifier: created.body.account.email, password: created.body.password },
  });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  return { accountId: created.body.account.id, owner: login.body.accessToken };
}

async function createParcel(
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<Parcel> {
  const response = await call<Parcel>(api, 'POST', '/parcels', {
    token,
    body: {
      recipientName: 'Ahmed Ben Ali',
      phone1: '98123456',
      governorateId: delegation.governorateId,
      delegationId: delegation.id,
      addressNote: '12 rue de la plage',
      codMillimes: 120_000,
      size: 'P',
      service: 'DELIVERY',
      goodsTypeId,
      ...overrides,
    },
    headers: { 'idempotency-key': randomUUID() },
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

function requestLabels(token: string, parcelIds: string[], format = 'A4') {
  return call<LabelBatch>(api, 'POST', '/labels', {
    token,
    body: { parcelIds, format },
    headers: { 'idempotency-key': randomUUID() },
  });
}

async function readPdf(token: string, id: string): Promise<Response> {
  return fetch(`${api.url}/labels/${id}/pdf`, { headers: { authorization: `Bearer ${token}` } });
}

/** Pages d'un PDF produit par Chromium (dictionnaires `/Type /Page`, hors `/Pages`) */
function pdfPages(bytes: Buffer): number {
  return bytes.toString('latin1').match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0;
}

async function waitFor<T>(read: () => Promise<T>, ok: (value: T) => boolean, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (ok(value)) return value;
    if (Date.now() > end) throw new Error(`Condition non atteinte : ${JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  await setSetting(api, 'identity.login_ip_per_minute', 1000);
  branch = await createBranch(api, 'T_LABELS');
  superAdmin = await tokenFor(
    (await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false }))
      .id,
  );
  commercialId = (await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branch] } }))
    .id;
  goodsTypeId = (await api.prisma.goodsType.findFirstOrThrow({ orderBy: { sort: 'asc' } })).id;
  const first = await api.prisma.delegation.findFirstOrThrow({
    where: { archivedAt: null },
    orderBy: { name: 'asc' },
  });
  delegation = { id: first.id, governorateId: first.governorateId };
});

afterAll(async () => {
  await api.close();
});

describe('DAT §8 POST /labels : demande d’un lot (décision n° 117)', () => {
  it('DS-04 §5.2, DS-10 §5.2 : lot en attente, une étiquette par carton plus le talon E…, audit sans destinataire', async () => {
    const { accountId, owner } = await merchant();
    const multi = await createParcel(owner, { cartonsCount: 3 });
    const exchange = await createParcel(owner, {
      service: 'DELIVERY_EXCHANGE',
      exchangeDescription: 'Chaussures pointure 41',
    });

    const response = await requestLabels(owner, [multi.id, exchange.id, multi.id], 'A4_ECO_4');
    expect(response.status, JSON.stringify(response.body)).toBe(202);
    // Doublons ignorés : 3 cartons + 1 carton + 1 talon d'échange = 5 étiquettes, 2 pages de 4
    expect(response.body).toMatchObject({
      status: 'PENDING',
      format: 'A4_ECO_4',
      parcelCount: 2,
      labelCount: 5,
      pageCount: 2,
      errorCode: null,
    });

    // DS-04 §3.2 : qui a imprimé quoi ; références seulement
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'shipments.labels.requested', targetId: response.body.id },
    });
    expect(audit.after).toMatchObject({ accountId, refs: [multi.ref, exchange.ref] });
    expect(JSON.stringify(audit.after)).not.toContain('Ahmed');
    // Règle d'or n° 4 : l'événement qui fera préparer le PDF part dans la même transaction
    const outbox = await api.prisma.outboxEvent.findMany({
      where: { eventType: 'shipments.label_batch.requested', aggregateId: response.body.id },
    });
    expect(outbox).toHaveLength(1);
    expect(JSON.stringify(outbox[0]!.payload)).not.toContain('98123456');
  });

  it('exige une Idempotency-Key (une par tentative)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    const response = await call(api, 'POST', '/labels', {
      token: owner,
      body: { parcelIds: [parcel.id], format: 'A4' },
    });
    expect(response.status).toBe(400);
  });

  it('DAT §10 : un colis d’un autre compte est refusé, désigné par sa position (422 LABEL_PARCELS_NOT_FOUND)', async () => {
    const a = await merchant();
    const b = await merchant();
    const mine = await createParcel(a.owner);
    const theirs = await createParcel(b.owner);
    const response = await requestLabels(a.owner, [mine.id, theirs.id]);
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      code: 'LABEL_PARCELS_NOT_FOUND',
      errors: [{ path: 'parcelIds.1', code: 'LABEL_PARCELS_NOT_FOUND' }],
    });
  });

  it('décision n° 67 : un colis supprimé ne s’imprime plus', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    const deleted = await call(api, 'DELETE', `/parcels/${parcel.ref}?version=${parcel.version}`, {
      token: owner,
    });
    expect(deleted.status).toBe(204);
    expect((await requestLabels(owner, [parcel.id])).status).toBe(422);
  });

  it('plafond du lot réglable (shipments.labels_max_per_batch) : 422 LABEL_BATCH_TOO_LARGE', async () => {
    const { owner } = await merchant();
    const first = await createParcel(owner);
    const second = await createParcel(owner);
    await setSetting(api, 'shipments.labels_max_per_batch', 1);
    try {
      const response = await requestLabels(owner, [first.id, second.id]);
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({ code: 'LABEL_BATCH_TOO_LARGE' });
    } finally {
      await api.prisma.setting.deleteMany({ where: { key: 'shipments.labels_max_per_batch' } });
      api.app.get(SettingsService).clear();
    }
  });

  it('décision n° 110 : un compte désactivé n’imprime plus (409 ACCOUNT_DISABLED)', async () => {
    const { accountId, owner } = await merchant();
    const parcel = await createParcel(owner);
    await api.prisma.account.update({ where: { id: accountId }, data: { status: 'DISABLED' } });
    const response = await requestLabels(owner, [parcel.id]);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_DISABLED' });
  });

  it('un lot ne se lit que par son demandeur ; PDF demandé trop tôt : 409 LABEL_BATCH_NOT_READY', async () => {
    const a = await merchant();
    const b = await merchant();
    const parcel = await createParcel(a.owner);
    const batch = (await requestLabels(a.owner, [parcel.id])).body;

    const status = await call<LabelBatch>(api, 'GET', `/labels/${batch.id}`, { token: a.owner });
    expect(status.status).toBe(200);
    expect(status.body.status).toBe('PENDING');
    expect((await readPdf(a.owner, batch.id)).status).toBe(409);

    expect((await call(api, 'GET', `/labels/${batch.id}`, { token: b.owner })).status).toBe(404);
    expect((await readPdf(b.owner, batch.id)).status).toBe(404);
  });
});

describe('DAT §4, §9 : PDF préparé par le worker lourd (file documents)', () => {
  let worker: INestApplicationContext;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    // Relais de l'outbox et consommateurs (events) + rendu Chromium (documents)
    worker = await NestFactory.createApplicationContext(
      WorkerModule.register([QUEUES.events, QUEUES.documents]),
      { logger: false },
    );
  }, 30_000);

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

  it('lot prêt : PDF aux bonnes pages, colis marqués imprimés (décision n° 119), écran prévenu', async () => {
    const { accountId, owner } = await merchant();
    const screen = await connect(owner);
    const messages: { id: string; status: string }[] = [];
    screen.on('shipments.labels.completed', (m: { id: string; status: string }) =>
      messages.push(m),
    );

    const multi = await createParcel(owner, { cartonsCount: 2 });
    const single = await createParcel(owner);
    const untouched = await createParcel(owner);
    const batch = (await requestLabels(owner, [multi.id, single.id], 'A4_ECO_2')).body;

    const ready = await waitFor(
      async () =>
        (await call<LabelBatch>(api, 'GET', `/labels/${batch.id}`, { token: owner })).body,
      (value) => value.status !== 'PENDING',
    );
    expect(ready).toMatchObject({ status: 'READY', labelCount: 3, pageCount: 2, errorCode: null });

    const pdf = await readPdf(owner, batch.id);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('cache-control')).toBe('no-store');
    expect(pdf.headers.get('content-disposition')).toMatch(/^inline; filename="bordereaux-/);
    const bytes = Buffer.from(await pdf.arrayBuffer());
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdfPages(bytes)).toBe(2);

    // Fichier rangé et rattaché à son lot (jamais libre : pas purgé)
    const file = await api.prisma.file.findFirstOrThrow({
      where: { linkedType: 'label_batch', linkedId: batch.id },
    });
    expect(file).toMatchObject({ purpose: 'PARCEL_LABELS', mime: 'application/pdf' });

    // Décision n° 119 : pastille « Imprimé » et filtre de la liste ; version inchangée
    const printed = await api.prisma.parcel.findUniqueOrThrow({ where: { id: multi.id } });
    expect(printed.labelPrintCount).toBe(1);
    expect(printed.labelPrintedAt).not.toBeNull();
    expect(printed.version).toBe(multi.version);
    const onlyPrinted = await call<{ items: { ref: string }[] }>(
      api,
      'GET',
      '/parcels?printed=true',
      { token: owner },
    );
    expect(onlyPrinted.body.items.map((p) => p.ref).sort()).toEqual([multi.ref, single.ref].sort());
    const notPrinted = await call<{ items: { ref: string; labelPrintCount: number }[] }>(
      api,
      'GET',
      '/parcels?printed=false',
      { token: owner },
    );
    expect(notPrinted.body.items).toEqual([
      expect.objectContaining({ ref: untouched.ref, labelPrintCount: 0 }),
    ]);

    // Écran du compte prévenu, identifiants et état seulement
    await waitFor(
      async () => messages,
      (list) => list.some((m) => m.id === batch.id),
    );
    expect(messages).toContainEqual({ id: batch.id, status: 'READY', accountId });
  });

  it('réimpression (DS-03 §8) : le compteur avance', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    for (const format of ['A4', 'A4_ECO_4']) {
      const batch = (await requestLabels(owner, [parcel.id], format)).body;
      await waitFor(
        async () =>
          (await call<LabelBatch>(api, 'GET', `/labels/${batch.id}`, { token: owner })).body,
        (value) => value.status === 'READY',
      );
    }
    const row = await api.prisma.parcel.findUniqueOrThrow({ where: { id: parcel.id } });
    expect(row.labelPrintCount).toBe(2);
  });

  it('DAT §15 : 100 bordereaux prêts en moins de 30 s', async () => {
    const { owner } = await merchant();
    const ids: string[] = [];
    for (let i = 0; i < 100; i++)
      ids.push((await createParcel(owner, { phone1: `9${String(1_000_000 + i)}` })).id);
    const started = Date.now();
    const batch = (await requestLabels(owner, ids, 'A4_ECO_4')).body;
    const ready = await waitFor(
      async () =>
        (await call<LabelBatch>(api, 'GET', `/labels/${batch.id}`, { token: owner })).body,
      (value) => value.status !== 'PENDING',
    );
    expect(ready.status).toBe('READY');
    expect(Date.now() - started).toBeLessThan(30_000);
    const bytes = Buffer.from(await (await readPdf(owner, batch.id)).arrayBuffer());
    expect(pdfPages(bytes)).toBe(25);
  }, 120_000);
});
