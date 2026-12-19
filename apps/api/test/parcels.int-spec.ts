// Test d'intégration : demande les services de développement (`pnpm infra:up`).
// Colis du marchand, lot 1 (DS-03 §4 et §5, DS-04 §4 et §3.1 ligne 9, DAT §7, §8, §12 ;
// décisions n° 65, 67, 96, 99, 110 à 114 ; questions n° 115 et 116).
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TokenService } from '../src/core/auth/token.service.js';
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
  state: string;
  recipientName: string;
  phone1: string;
  codMillimes: number;
  deliveryFeeMillimes: number;
  insurance: boolean;
  insuranceFeeMillimes: number | null;
  size: string;
  service: string;
  cartonsCount: number;
  cartons: { index: number; total: number; ref: string }[];
  exchange: { ref: string; description: string; status: string } | null;
  subAccountId: string | null;
  orderId: string | null;
  timeSlot: string | null;
  version: number;
}

interface ParcelPage {
  items: { ref: string; state: string; subAccountId: string | null }[];
  page: number;
  pageSize: number;
  total: number;
}

interface Account {
  id: string;
  version: number;
  email: string;
}

let api: TestApi;
let branch: string;
let superAdmin: string;
let commercialId: string;
let goodsTypeId: string;
/** Deux délégations de gouvernorats différents (contrôle de cohérence, décision n° 65) */
let delegationA: { id: string; governorateId: string };
let delegationB: { id: string; governorateId: string };

async function tokenFor(userId: string): Promise<string> {
  const user = await api.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return api.app
    .get(TokenService)
    .signAccess({ userId, sessionId: randomUUID(), authVersion: user.authVersion }, 600);
}

/** Compte client neuf (coûts du gabarit : 7 000, +3 000 Moyen, +6 000 Grand) et jeton du gérant */
async function merchant(
  overrides: Record<string, unknown> = {},
): Promise<{ account: Account; owner: string }> {
  const created = await call<{ account: Account; password: string }>(api, 'POST', '/accounts', {
    token: superAdmin,
    body: await accountBody(api, branch, { salesRepId: commercialId, ...overrides }, superAdmin),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const login = await call<{ accessToken: string }>(api, 'POST', '/auth/login', {
    body: { identifier: created.body.account.email, password: created.body.password },
  });
  expect(login.status, JSON.stringify(login.body)).toBe(200);
  return { account: created.body.account, owner: login.body.accessToken };
}

/** Corps valide de `POST /parcels` (DS-03 §4.2), sans champ Pro */
function parcelBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    recipientName: 'Ahmed Ben Ali',
    phone1: '98123456',
    governorateId: delegationA.governorateId,
    delegationId: delegationA.id,
    addressNote: '12 rue de la plage',
    codMillimes: 120_000,
    size: 'P',
    service: 'DELIVERY',
    goodsTypeId,
    ...overrides,
  };
}

async function createParcel(
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<Parcel> {
  const response = await call<Parcel>(api, 'POST', '/parcels', {
    token,
    body: parcelBody(overrides),
    headers: { 'idempotency-key': randomUUID() },
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

async function createShop(owner: string, name: string): Promise<{ id: string }> {
  const response = await call<{ id: string }>(api, 'POST', '/sub-accounts', {
    token: owner,
    body: { businessName: name },
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

beforeAll(async () => {
  api = await startApi();
  await resetData(api);
  // Chaque scénario connecte un gérant neuf : limite de connexions par IP relevée (base de test)
  await setSetting(api, 'identity.login_ip_per_minute', 1000);
  branch = await createBranch(api, 'T_PARCELS');
  superAdmin = await tokenFor(
    (await createUser(api, { roles: ['SUPER_ADMIN'], scope: { global: true }, mfaEnabled: false }))
      .id,
  );
  commercialId = (await createUser(api, { roles: ['COMMERCIAL'], scope: { branchIds: [branch] } }))
    .id;
  const goodsType = await api.prisma.goodsType.findFirstOrThrow({ orderBy: { sort: 'asc' } });
  goodsTypeId = goodsType.id;
  const first = await api.prisma.delegation.findFirstOrThrow({
    where: { archivedAt: null },
    orderBy: { name: 'asc' },
  });
  const second = await api.prisma.delegation.findFirstOrThrow({
    where: { archivedAt: null, governorateId: { not: first.governorateId } },
    orderBy: { name: 'asc' },
  });
  delegationA = { id: first.id, governorateId: first.governorateId };
  delegationB = { id: second.id, governorateId: second.governorateId };
});

afterAll(async () => {
  await api.close();
});

describe('DS-03 §4.2 : création d’un colis en EXCR, frais TTC du compte (décisions n° 99 et 112)', () => {
  it('colis Petit : EXCR, frais = coût de base, carton unique, événement CREATED, outbox et audit sans donnée personnelle', async () => {
    const { account, owner } = await merchant();
    const parcel = await createParcel(owner);

    expect(parcel.ref).toMatch(/^S\d{10}$/);
    expect(parcel.state).toBe('EXCR');
    expect(parcel.deliveryFeeMillimes).toBe(7000);
    expect(parcel.insuranceFeeMillimes).toBeNull();
    expect(parcel.cartons).toEqual([{ index: 1, total: 1, ref: parcel.ref }]);
    expect(parcel.exchange).toBeNull();

    // Règle d'or n° 1 : le changement est tracé dans parcel_events (ajout seulement)
    const events = await api.prisma.parcelEvent.findMany({ where: { parcelId: parcel.id } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ fromState: null, toState: 'EXCR', eventType: 'CREATED' });

    // Règle d'or n° 4 : l'événement d'outbox part dans la même transaction, sans donnée personnelle
    const outbox = await api.prisma.outboxEvent.findMany({
      where: { eventType: 'shipments.parcel.created', aggregateId: parcel.id },
    });
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.accountId).toBe(account.id);
    expect(outbox[0]!.payload).toMatchObject({ ref: parcel.ref, accountId: account.id });
    expect(JSON.stringify(outbox[0]!.payload)).not.toContain('Ahmed');
    expect(JSON.stringify(outbox[0]!.payload)).not.toContain('98123456');

    // Traçabilité DS-04 §3.2 : audit de la saisie, jamais le destinataire
    const audit = await api.prisma.auditLog.findFirstOrThrow({
      where: { action: 'shipments.parcel.created', targetId: parcel.id },
    });
    expect(JSON.stringify(audit.after)).not.toContain('Ahmed');
    expect(JSON.stringify(audit.after)).not.toContain('98123456');
  });

  it('frais Moyen et Grand : supplément du compte ajouté au coût de base (décision n° 99)', async () => {
    const { owner } = await merchant();
    expect((await createParcel(owner, { size: 'M' })).deliveryFeeMillimes).toBe(10_000);
    expect((await createParcel(owner, { size: 'G' })).deliveryFeeMillimes).toBe(13_000);
  });

  it('assurance Premium : +10 DT TTC par défaut (paramètre shipments.insurance_fee_millimes)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner, { insurance: true });
    expect(parcel.insurance).toBe(true);
    expect(parcel.insuranceFeeMillimes).toBe(10_000);
    // Les frais de livraison n'incluent pas l'assurance, facturée seulement si livré (DS-03 §4.2)
    expect(parcel.deliveryFeeMillimes).toBe(7000);
  });

  it('plusieurs cartons : sous-étiquettes S…-n/N (DS-01 §2)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner, { cartonsCount: 3 });
    expect(parcel.cartons).toEqual([
      { index: 1, total: 3, ref: `${parcel.ref}-1/3` },
      { index: 2, total: 3, ref: `${parcel.ref}-2/3` },
      { index: 3, total: 3, ref: `${parcel.ref}-3/3` },
    ]);
  });

  it('Livraison + échange : E… aux mêmes 10 chiffres, statut PENDING (décision n° 113, AV-05)', async () => {
    const { owner } = await merchant({ offer: 'PRO' });
    const parcel = await createParcel(owner, {
      service: 'DELIVERY_EXCHANGE',
      exchangeDescription: 'Ancienne paire de chaussures',
    });
    expect(parcel.exchange).toEqual({
      ref: `E${parcel.ref.slice(1)}`,
      description: 'Ancienne paire de chaussures',
      status: 'PENDING',
    });
  });

  it('anti-doublon (DAT §12) : même clé, même contenu → le même colis, sans double', async () => {
    const { account, owner } = await merchant();
    const key = randomUUID();
    const body = parcelBody();
    const first = await call<Parcel>(api, 'POST', '/parcels', {
      token: owner,
      body,
      headers: { 'idempotency-key': key },
    });
    expect(first.status).toBe(201);
    const replay = await call<Parcel>(api, 'POST', '/parcels', {
      token: owner,
      body,
      headers: { 'idempotency-key': key },
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
    expect(replay.body.ref).toBe(first.body.ref);
    expect(await api.prisma.parcel.count({ where: { accountId: account.id } })).toBe(1);
    // Clé exigée (décision n° 110) : sans en-tête, rien n'est créé
    const missing = await call(api, 'POST', '/parcels', { token: owner, body });
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REQUIRED' });
  });

  it('compte DISABLED : création suspendue, lecture permise (décision n° 110)', async () => {
    const { account, owner } = await merchant();
    const parcel = await createParcel(owner);
    // Statut posé directement : la désactivation par l'API couperait aussi la session du gérant
    // (accounts.int-spec la couvre) ; ici on vérifie la garde du serveur, défense en profondeur
    await api.prisma.account.update({
      where: { id: account.id },
      data: { status: 'DISABLED' },
    });
    const refused = await call(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody(),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'ACCOUNT_DISABLED' });
    const read = await call<Parcel>(api, 'GET', `/parcels/${parcel.ref}`, { token: owner });
    expect(read.status).toBe(200);
  });
});

describe('DS-03 §4.2 : refus de la création, erreurs sous leur champ', () => {
  it('TG réservé à la rectification au quai (décision n° 112) : refusé à la saisie', async () => {
    const { owner } = await merchant();
    const response = await call(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ size: 'TG' }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('Récupération pas encore offerte (AV-18) : PARCEL_SERVICE_NOT_AVAILABLE sous le champ', async () => {
    const { owner } = await merchant();
    const response = await call<{ errors: { path: string; code: string }[] }>(
      api,
      'POST',
      '/parcels',
      {
        token: owner,
        body: parcelBody({ service: 'PICKUP_RETURN' }),
        headers: { 'idempotency-key': randomUUID() },
      },
    );
    expect(response.status).toBe(422);
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ path: 'service', code: 'PARCEL_SERVICE_NOT_AVAILABLE' }),
    );
  });

  it('Livraison + échange sans article à récupérer (DS-04 §4.1.5) : refus', async () => {
    const { owner } = await merchant();
    const response = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ service: 'DELIVERY_EXCHANGE' }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe('PARCEL_EXCHANGE_DESCRIPTION_REQUIRED');
  });

  it('champs Pro sur un compte Lite (décision n° 114) : PARCEL_PRO_FIELD_NOT_ALLOWED', async () => {
    const { owner } = await merchant({ offer: 'LITE' });
    const response = await call<{ errors: { path: string }[] }>(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ orderId: 'CMD-42', timeSlot: 'MORNING' }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'PARCEL_PRO_FIELD_NOT_ALLOWED' });
  });

  it('délégation d’un autre gouvernorat (décision n° 65) : ACCOUNT_DELEGATION_MISMATCH', async () => {
    const { owner } = await merchant();
    const response = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ delegationId: delegationB.id }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe('ACCOUNT_DELEGATION_MISMATCH');
  });

  it('type de marchandise inconnu (décision n° 111) : PARCEL_GOODS_TYPE_NOT_FOUND', async () => {
    const { owner } = await merchant();
    const response = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ goodsTypeId: randomUUID() }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe('PARCEL_GOODS_TYPE_NOT_FOUND');
  });

  it('boutique d’un autre compte (DS-04 §4.1) : SUB_ACCOUNT_NOT_FOUND', async () => {
    const other = await merchant({ offer: 'PRO' });
    const foreignShop = await createShop(other.owner, 'Boutique étrangère');
    const { owner } = await merchant({ offer: 'PRO' });
    const response = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: owner,
      body: parcelBody({ subAccountId: foreignShop.id }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(response.status).toBe(422);
    expect(response.body.code).toBe('SUB_ACCOUNT_NOT_FOUND');
  });
});

describe('DS-04 §4.1 et §3.1 ligne 9 : champs Pro et affectation des boutiques', () => {
  it('colis Pro complet : boutique, Order ID, ouverture, fragile, créneau', async () => {
    const { owner } = await merchant({ offer: 'PRO' });
    const shop = await createShop(owner, 'Maison Amira');
    const parcel = await createParcel(owner, {
      subAccountId: shop.id,
      orderId: 'SHOPIFY-1042',
      openingAllowed: true,
      fragile: true,
      timeSlot: 'AFTERNOON',
    });
    expect(parcel).toMatchObject({
      subAccountId: shop.id,
      orderId: 'SHOPIFY-1042',
      timeSlot: 'AFTERNOON',
    });
  });

  it('membre affecté : boutique obligatoire et dans l’affectation ; liste et form-data filtrées', async () => {
    const { account, owner } = await merchant({ offer: 'PRO' });
    const shopA = await createShop(owner, 'Boutique A');
    const shopB = await createShop(owner, 'Boutique B');
    await createParcel(owner, { subAccountId: shopA.id });
    const inB = await createParcel(owner, { subAccountId: shopB.id });

    const member = await createUser(api, {
      roles: ['PRO_CONFIRMATEUR'],
      audience: 'MERCHANT',
      scope: { accountIds: [account.id], subAccountIds: [shopB.id] },
    });
    const memberToken = await tokenFor(member.id);

    // Hors affectation : refus sous le champ (décision n° 114, mon choix consigné au plan)
    const refused = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: memberToken,
      body: parcelBody({ subAccountId: shopA.id }),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe('SUB_ACCOUNT_NOT_FOUND');
    // Sans boutique : refus aussi (membre affecté → boutique obligatoire)
    const missing = await call<{ code: string }>(api, 'POST', '/parcels', {
      token: memberToken,
      body: parcelBody(),
      headers: { 'idempotency-key': randomUUID() },
    });
    expect(missing.status).toBe(422);

    // La liste ne montre que les colis de ses boutiques (DS-04 §3.1 ligne 9)
    const list = await call<ParcelPage>(api, 'GET', '/parcels', { token: memberToken });
    expect(list.status).toBe(200);
    expect(list.body.items.map((p) => p.ref)).toEqual([inB.ref]);

    // form-data : seules ses boutiques
    const formData = await call<{ subAccounts: { id: string }[] }>(
      api,
      'GET',
      '/parcels/form-data',
      { token: memberToken },
    );
    expect(formData.body.subAccounts.map((s) => s.id)).toEqual([shopB.id]);
  });

  it('form-data d’un compte Lite : coûts du compte, types de marchandise, aucune boutique', async () => {
    const { owner } = await merchant({ offer: 'LITE' });
    const response = await call<{
      offer: string;
      deliveryCostMillimes: number;
      mediumSupplementMillimes: number;
      largeSupplementMillimes: number;
      insuranceFeeMillimes: number;
      goodsTypes: { code: string }[];
      subAccounts: unknown[];
    }>(api, 'GET', '/parcels/form-data', { token: owner });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      offer: 'LITE',
      deliveryCostMillimes: 7000,
      mediumSupplementMillimes: 3000,
      largeSupplementMillimes: 6000,
      insuranceFeeMillimes: 10_000,
      subAccounts: [],
    });
    expect(response.body.goodsTypes.length).toBeGreaterThanOrEqual(7);
  });
});

describe('DS-03 §5.1 : modification et suppression d’un brouillon EXCR seulement', () => {
  it('PATCH : champs fusionnés, frais recalculés, version incrémentée, cartons remplacés', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    const updated = await call<Parcel>(api, 'PATCH', `/parcels/${parcel.ref}`, {
      token: owner,
      body: { version: parcel.version, size: 'G', cartonsCount: 2, codMillimes: 99_000 },
    });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body.deliveryFeeMillimes).toBe(13_000);
    expect(updated.body.codMillimes).toBe(99_000);
    expect(updated.body.version).toBeGreaterThan(parcel.version);
    expect(updated.body.cartons.map((c) => c.ref)).toEqual([
      `${parcel.ref}-1/2`,
      `${parcel.ref}-2/2`,
    ]);
    // Journal : une ligne UPDATED de plus
    const events = await api.prisma.parcelEvent.findMany({ where: { parcelId: parcel.id } });
    expect(events.map((e) => e.eventType).sort()).toEqual(['CREATED', 'UPDATED']);
  });

  it('version périmée : 409 VERSION_CONFLICT, rien ne change', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    const stale = await call(api, 'PATCH', `/parcels/${parcel.ref}`, {
      token: owner,
      body: { version: parcel.version + 10, remark: 'perdu' },
    });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'VERSION_CONFLICT' });
  });

  it('colis déjà expédié : 409 PARCEL_NOT_EDITABLE (modification et suppression)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    // L'étape 1 n'a pas encore de transition par l'API : état avancé posé directement en base
    await api.prisma.parcel.update({ where: { id: parcel.id }, data: { state: 'RAM' } });
    const patch = await call(api, 'PATCH', `/parcels/${parcel.ref}`, {
      token: owner,
      body: { version: parcel.version, remark: 'trop tard' },
    });
    expect(patch.status).toBe(409);
    expect(patch.body).toMatchObject({ code: 'PARCEL_NOT_EDITABLE' });
    const remove = await call(api, 'DELETE', `/parcels/${parcel.ref}?version=${parcel.version}`, {
      token: owner,
    });
    expect(remove.status).toBe(409);
  });

  it('suppression douce (décision n° 67) : deleted_at posé, colis introuvable ensuite', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    const removed = await call(api, 'DELETE', `/parcels/${parcel.ref}?version=${parcel.version}`, {
      token: owner,
    });
    expect(removed.status).toBe(204);
    const row = await api.prisma.parcel.findUniqueOrThrow({ where: { id: parcel.id } });
    expect(row.deletedAt).not.toBeNull();
    expect((await call(api, 'GET', `/parcels/${parcel.ref}`, { token: owner })).status).toBe(404);
    const list = await call<ParcelPage>(api, 'GET', '/parcels', { token: owner });
    expect(list.body.total).toBe(0);
    // DELETED tracé dans le journal
    const events = await api.prisma.parcelEvent.findMany({ where: { parcelId: parcel.id } });
    expect(events.map((e) => e.eventType)).toContain('DELETED');
  });

  it('DAT §7 : parcel_events est en ajout seulement (UPDATE et DELETE refusés par la base)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    await expect(
      api.prisma.$executeRawUnsafe(
        `UPDATE shipments.parcel_events SET reason = 'x' WHERE parcel_id = '${parcel.id}'`,
      ),
    ).rejects.toThrow(/ajout seulement/);
    await expect(
      api.prisma.$executeRawUnsafe(
        `DELETE FROM shipments.parcel_events WHERE parcel_id = '${parcel.id}'`,
      ),
    ).rejects.toThrow(/ajout seulement/);
  });
});

describe('DS-03 §5 : liste, fiche, frise, isolement entre comptes', () => {
  it('onglets et filtres : EXCR par défaut de l’onglet créés, ACTIVE après expédition, recherche q', async () => {
    const { owner } = await merchant();
    const draft = await createParcel(owner, { recipientName: 'Salma Trabelsi' });
    const shipped = await createParcel(owner, { phone1: '55111222' });
    await api.prisma.parcel.update({ where: { id: shipped.id }, data: { state: 'RAM' } });

    const created = await call<ParcelPage>(api, 'GET', '/parcels?tab=EXCR', { token: owner });
    expect(created.body.items.map((p) => p.ref)).toEqual([draft.ref]);

    const active = await call<ParcelPage>(api, 'GET', '/parcels?tab=ACTIVE', { token: owner });
    expect(active.body.items.map((p) => p.ref)).toEqual([shipped.ref]);
    expect(active.body.items[0]!.state).toBe('RAM');

    // Recherche par référence, nom ou téléphone (DS-03 §5)
    const byRef = await call<ParcelPage>(api, 'GET', `/parcels?q=${draft.ref}`, { token: owner });
    expect(byRef.body.items.map((p) => p.ref)).toEqual([draft.ref]);
    const byName = await call<ParcelPage>(api, 'GET', '/parcels?q=salma', { token: owner });
    expect(byName.body.items.map((p) => p.ref)).toEqual([draft.ref]);
    const byPhone = await call<ParcelPage>(api, 'GET', '/parcels?q=55111222', { token: owner });
    expect(byPhone.body.items.map((p) => p.ref)).toEqual([shipped.ref]);

    // Pages numérotées (décision n° 96) : tailles proposées seulement (25, 50, 100)
    const page = await call<ParcelPage>(api, 'GET', '/parcels?page=1&pageSize=25', {
      token: owner,
    });
    expect(page.body).toMatchObject({ page: 1, pageSize: 25, total: 2 });
    expect(page.body.items).toHaveLength(2);
    expect((await call(api, 'GET', '/parcels?pageSize=7', { token: owner })).status).toBe(400);
  });

  it('frise chronologique : CREATED puis UPDATED, datés (DS-03 §5.2)', async () => {
    const { owner } = await merchant();
    const parcel = await createParcel(owner);
    await call(api, 'PATCH', `/parcels/${parcel.ref}`, {
      token: owner,
      body: { version: parcel.version, remark: 'Appeler avant' },
    });
    const timeline = await call<{ eventType: string; toState: string; occurredAt: string }[]>(
      api,
      'GET',
      `/parcels/${parcel.ref}/timeline`,
      { token: owner },
    );
    expect(timeline.status).toBe(200);
    expect(timeline.body.map((e) => e.eventType)).toEqual(['CREATED', 'UPDATED']);
    expect(timeline.body[0]!.toState).toBe('EXCR');
    expect(new Date(timeline.body[0]!.occurredAt).getTime()).not.toBeNaN();
  });

  it('isolement entre comptes (DAT §10) : le colis d’un autre compte est introuvable', async () => {
    const a = await merchant();
    const b = await merchant();
    const parcel = await createParcel(a.owner);
    expect((await call(api, 'GET', `/parcels/${parcel.ref}`, { token: b.owner })).status).toBe(404);
    expect(
      (await call(api, 'GET', `/parcels/${parcel.ref}/timeline`, { token: b.owner })).status,
    ).toBe(404);
    expect(
      (
        await call(api, 'PATCH', `/parcels/${parcel.ref}`, {
          token: b.owner,
          body: { version: parcel.version, remark: 'intrusion' },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await call(api, 'DELETE', `/parcels/${parcel.ref}?version=${parcel.version}`, {
          token: b.owner,
        })
      ).status,
    ).toBe(404);
    const list = await call<ParcelPage>(api, 'GET', '/parcels', { token: b.owner });
    expect(list.body.total).toBe(0);
  });
});

describe('DS-03 §4.1 et §4.2 : aides à la saisie', () => {
  it('auto-complétion par téléphone : dernier colis du compte seulement, null sinon (AV-11 sans Trust Score)', async () => {
    const a = await merchant();
    const b = await merchant();
    await createParcel(a.owner, { recipientName: 'Premier Nom', addressNote: 'Ancienne adresse' });
    await createParcel(a.owner, { recipientName: 'Nom Récent', addressNote: 'Nouvelle adresse' });

    const found = await call<{ recipientName: string; addressNote: string }>(
      api,
      'GET',
      '/recipients/98123456',
      { token: a.owner },
    );
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({
      recipientName: 'Nom Récent',
      addressNote: 'Nouvelle adresse',
    });

    // L'autre compte ne voit rien : pas de fuite entre marchands
    const other = await call(api, 'GET', '/recipients/98123456', { token: b.owner });
    expect(other.status).toBe(200);
    expect(other.body).toBeFalsy();
  });

  it('Smart Paste : téléphone, gouvernorat et délégation reconnus, rien n’est créé', async () => {
    const { owner } = await merchant();
    const delegation = await api.prisma.delegation.findUniqueOrThrow({
      where: { id: delegationA.id },
      include: { governorate: true },
    });
    const text = `Ahmed Ben Ali 98 123 456 ${delegation.governorate.name} ${delegation.name} 12 rue de la plage`;
    const before = await api.prisma.parcel.count();
    const response = await call<{ phone1: string | null; delegationId: string | null }>(
      api,
      'POST',
      '/parcels/smart-paste',
      { token: owner, body: { text } },
    );
    expect([200, 201]).toContain(response.status);
    expect(response.body.phone1).toBe('98123456');
    expect(response.body.delegationId).toBe(delegation.id);
    expect(await api.prisma.parcel.count()).toBe(before);
  });
});

describe('DAT §9 : écrans du compte prévenus en direct (shipments.parcel.changed)', () => {
  let worker: INestApplicationContext;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    // Le consommateur shipments.realtime tourne dans le worker critique (file events)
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

  async function waitFor<T>(read: () => T, ok: (value: T) => boolean, ms = 8_000) {
    const end = Date.now() + ms;
    for (;;) {
      const value = read();
      if (ok(value)) return value;
      if (Date.now() > end) throw new Error(`Condition non atteinte : ${JSON.stringify(value)}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  it('un colis créé arrive aux écrans du compte (salle account:{id}), jamais à un autre compte', async () => {
    const a = await merchant();
    const b = await merchant();
    const screenA = await connect(a.owner);
    const screenB = await connect(b.owner);
    const messagesA: unknown[] = [];
    const messagesB: unknown[] = [];
    screenA.on('shipments.parcel.changed', (m: unknown) => messagesA.push(m));
    screenB.on('shipments.parcel.changed', (m: unknown) => messagesB.push(m));

    const parcel = await createParcel(a.owner);
    await waitFor(
      () => messagesA,
      (messages) => messages.some((m) => (m as { ref: string }).ref === parcel.ref),
    );
    // Identifiants seulement, jamais de donnée du destinataire (DAT §9)
    expect(messagesA).toContainEqual({
      id: parcel.id,
      ref: parcel.ref,
      accountId: a.account.id,
      version: parcel.version,
    });
    expect(JSON.stringify(messagesA)).not.toContain('Ahmed');
    expect(messagesB).toEqual([]);
  });
});
