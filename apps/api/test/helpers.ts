// Outils des tests d'intégration : application démarrée, base remise à zéro, comptes de test.
import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import sharp from 'sharp';
import { ApiModule } from '../src/api.module.js';
import { PrismaService } from '../src/core/database/prisma.service.js';
import { configureHttp } from '../src/core/http/configure-http.js';
import { MAIL_TRANSPORT, type MailMessage } from '../src/core/mail/mail-sender.js';
import { setupRealtime } from '../src/core/realtime/setup-realtime.js';
import { RedisService } from '../src/core/redis/redis.service.js';
import { SettingsService } from '../src/core/settings/settings.service.js';
import { GEO_CACHE_VERSION_KEY } from '../src/modules/geo/application/geo-cache.js';
import { FEATURE_KEYS } from '../src/modules/identity/public/permissions.js';
import { SYSTEM_ROLES } from '../src/modules/identity/public/system-roles.js';

export const PASSWORD = 'Une phrase de passe solide 2026';

export interface TestApi {
  app: INestApplication;
  /** Racine du serveur (temps réel) */
  origin: string;
  /** Racine de l'API : origin + /api/v1 */
  url: string;
  prisma: PrismaService;
  redis: RedisService;
  /** E-mails « envoyés » (aucun serveur SMTP pendant les tests) */
  mailbox: TestMailbox;
  close(): Promise<void>;
}

/** Remplace le transport SMTP : garde les messages, peut simuler une panne. */
export class TestMailbox {
  messages: (MailMessage & { from: string })[] = [];
  failing = false;

  sendMail(message: MailMessage & { from: string }): Promise<unknown> {
    if (this.failing)
      return Promise.reject(Object.assign(new Error('SMTP en panne'), { code: 'ECONNECTION' }));
    this.messages.push(message);
    return Promise.resolve({});
  }

  /** Code à 6 chiffres du dernier e-mail reçu par cette adresse. */
  lastCode(to: string): string {
    const message = this.messages.findLast((m) => m.to === to);
    const code = message?.text.match(/^\d{6}$/m)?.[0];
    if (!code) throw new Error(`Aucun code reçu par ${to}`);
    return code;
  }

  clear(): void {
    this.messages = [];
    this.failing = false;
  }
}

export async function startApi(): Promise<TestApi> {
  const mailbox = new TestMailbox();
  const moduleRef = await Test.createTestingModule({ imports: [ApiModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mailbox)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureHttp(app);
  // Une seule application par fichier de test : @Transactional (nestjs-cls) garde une instance statique
  setupRealtime(app);
  await app.listen(0, '127.0.0.1');
  return {
    app,
    origin: await app.getUrl(),
    url: `${await app.getUrl()}/api/v1`,
    prisma: app.get(PrismaService),
    redis: app.get(RedisService),
    mailbox,
    close: () => app.close(),
  };
}

/** Vide les données créées par les tests ; garde gouvernorats, délégations et rôles livrés. */
export async function resetData(api: TestApi): Promise<void> {
  await api.prisma.$executeRawUnsafe(
    'TRUNCATE identity.sessions, identity.user_scopes, identity.user_roles, identity.users, ' +
      'shipments.label_batches, shipments.parcel_events, shipments.exchange_items, shipments.cartons, ' +
      'shipments.parcels, ' +
      'accounts.sub_accounts, accounts.account_documents, accounts.pickup_addresses, accounts.accounts, ' +
      'platform.files, ' +
      'platform.audit_log, platform.settings, platform.outbox, platform.processed_events, ' +
      'platform.idempotency_keys',
  );
  // Rôles personnalisés créés par les tests (décision n° 50) ; les rôles livrés restent
  await api.prisma.$executeRawUnsafe('DELETE FROM identity.roles WHERE is_system = false');
  // Pas de TRUNCATE CASCADE ici : il viderait aussi les délégations, qui pointent vers circuits et agences
  await api.prisma.$executeRawUnsafe(
    'UPDATE geo.delegations SET default_circuit_id = NULL, version = 1',
  );
  await api.prisma.$executeRawUnsafe('DELETE FROM geo.circuit_open_days');
  await api.prisma.$executeRawUnsafe('DELETE FROM geo.circuits');
  await api.prisma.$executeRawUnsafe('DELETE FROM geo.branches');
  // Le référentiel a changé sans passer par l'API : cache geo invalidé
  await api.redis.client.incr(GEO_CACHE_VERSION_KEY);
  api.mailbox.clear();
  const keys = [
    ...(await api.redis.client.keys('droppex:limit:*')),
    ...(await api.redis.client.keys('droppex:identity:mfa-code:*')),
    ...(await api.redis.client.keys('droppex:identity:screen-lock:*')),
  ];
  if (keys.length > 0) await api.redis.client.del(...keys);
  api.app.get(SettingsService).clear();
}

/** Remplace un paramètre pour le test (règle d'or n° 7). */
export async function setSetting(api: TestApi, key: string, value: unknown): Promise<void> {
  await api.prisma.setting.create({
    data: { key, value: value as object, effectiveFrom: new Date(0) },
  });
  api.app.get(SettingsService).clear();
}

let passwordHash: Promise<string> | undefined;

export interface TestUserOptions {
  roles: string[];
  /** Périmètres (DAT §10) : global, agences, comptes clients (marchands), boutiques affectées (équipe Pro) */
  scope?: {
    global?: boolean;
    branchIds?: string[];
    accountIds?: string[];
    subAccountIds?: string[];
  };
  status?: 'ACTIVE' | 'DISABLED';
  /** Compte sans e-mail, connexion par téléphone (`email` renvoyé = le téléphone) */
  phoneOnly?: boolean;
  /** 2FA du compte (décision n° 55) ; par défaut, activée si un des rôles est sensible, comme à la création */
  mfaEnabled?: boolean;
  /** Public du compte ; `STAFF` par défaut */
  audience?: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
  /** Mots de passe faibles autorisés (décision n° 60) */
  weakPasswordAllowed?: boolean;
}

/** Crée un compte directement en base (plus rapide que `POST /admin/users`, testé à part). */
export async function createUser(
  api: TestApi,
  options: TestUserOptions,
): Promise<{ id: string; email: string }> {
  passwordHash ??= hash(PASSWORD, {
    algorithm: 2,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  const email = `test-${randomUUID()}@droppex.test`;
  const phone = `+2162${String(randomInt(0, 10_000_000)).padStart(7, '0')}`;
  const roles = await api.prisma.role.findMany({ where: { code: { in: options.roles } } });
  const scopes = [
    ...(options.scope?.global ? [{ scopeType: 'GLOBAL' as const }] : []),
    ...(options.scope?.branchIds ?? []).map((scopeId) => ({
      scopeType: 'BRANCH' as const,
      scopeId,
    })),
    ...(options.scope?.accountIds ?? []).map((scopeId) => ({
      scopeType: 'ACCOUNT' as const,
      scopeId,
    })),
    ...(options.scope?.subAccountIds ?? []).map((scopeId) => ({
      scopeType: 'SUB_ACCOUNT' as const,
      scopeId,
    })),
  ];
  const user = await api.prisma.user.create({
    data: {
      audience: options.audience ?? 'STAFF',
      ...(options.phoneOnly ? { phone } : { email }),
      displayName: 'Compte de test',
      passwordHash: await passwordHash,
      status: options.status ?? 'ACTIVE',
      mfaEnabled: options.mfaEnabled ?? roles.some((r) => r.mfaRequired),
      weakPasswordAllowed: options.weakPasswordAllowed ?? false,
      roles: { create: roles.map((r) => ({ roleId: r.id })) },
      scopes: { create: scopes },
    },
  });
  return { id: user.id, email: options.phoneOnly ? phone : email };
}

export async function createBranch(api: TestApi, code: string): Promise<string> {
  const branch = await api.prisma.branch.create({
    data: { code, name: `Agence ${code}`, kind: 'AGENCY' },
  });
  return branch.id;
}

export interface JsonResponse<T = unknown> {
  status: number;
  body: T;
  headers: Headers;
}

export async function call<T = Record<string, unknown>>(
  api: TestApi,
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<JsonResponse<T>> {
  const form = options.body instanceof FormData;
  const response = await fetch(`${api.url}${path}`, {
    method,
    headers: {
      ...(options.body !== undefined && !form ? { 'content-type': 'application/json' } : {}),
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
    body: form
      ? (options.body as FormData)
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text
      ? (response.headers.get('content-type') ?? '').includes('json')
        ? JSON.parse(text)
        : text
      : undefined) as T,
    headers: response.headers,
  };
}

/** Connexion d'un compte sans double authentification : jeton d'accès. */
export async function login(api: TestApi, email: string): Promise<string> {
  const response = await call<{ accessToken: string }>(api, 'POST', '/auth/login', {
    body: { identifier: email, password: PASSWORD },
  });
  if (response.status !== 200) throw new Error(`connexion refusée : ${response.status}`);
  return response.body.accessToken;
}

/**
 * Remet les rôles livrés comme le seed les crée (nom, sensibilité, droits) : un test qui
 * les modifie par `/admin/roles` ne doit pas changer la matrice des autres fichiers (décision n° 50).
 */
export async function restoreSystemRoles(api: TestApi): Promise<void> {
  for (const role of SYSTEM_ROLES) {
    const saved = await api.prisma.role.update({
      where: { code: role.code },
      data: { name: role.name, mfaRequired: role.mfaRequired, scopeKind: role.scopeKind },
    });
    await api.prisma.rolePermission.deleteMany({ where: { roleId: saved.id } });
    await api.prisma.rolePermission.createMany({
      data: FEATURE_KEYS.map((featureKey) => ({
        roleId: saved.id,
        featureKey,
        level: role.permissions[featureKey] ?? 'HIDDEN',
      })),
    });
  }
}

/** Identifiants neufs pour un compte client (e-mail et téléphone 1 uniques). */
export function freshIdentifiers(): { email: string; phone1: string } {
  return {
    email: `client-${randomUUID()}@droppex.test`,
    phone1: `+2165${String(randomInt(0, 10_000_000)).padStart(7, '0')}`,
  };
}

/** Petite image PNG valide (pièce légale de test) */
export function testImage(color = 'blue'): Promise<Buffer> {
  return sharp({ create: { width: 16, height: 10, channels: 3, background: color } })
    .png()
    .toBuffer();
}

/** Formulaire `multipart/form-data` d'un envoi de fichier (champ `file`) */
export function fileForm(buffer: Buffer, mime = 'image/png', name = 'piece.png'): FormData {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(buffer)], { type: mime }), name);
  return form;
}

/** Envoie une image avec ce jeton sur une route d'envoi (`POST /accounts/files`, `POST /accounts/sub-account-files`, `POST /sub-accounts/files`) */
export async function uploadImage(
  api: TestApi,
  token: string,
  path: string,
  buffer?: Buffer,
): Promise<string> {
  const response = await call<{ fileId: string }>(api, 'POST', path, {
    token,
    body: fileForm(buffer ?? (await testImage())),
  });
  if (response.status !== 201) throw new Error(`envoi refusé : ${JSON.stringify(response.body)}`);
  return response.body.fileId;
}

/** Envoie une image de pièce légale avec ce jeton (`POST /accounts/files`, décision n° 89) */
export function uploadDocument(api: TestApi, token: string, buffer?: Buffer): Promise<string> {
  return uploadImage(api, token, '/accounts/files', buffer);
}

/**
 * Corps valide de `POST /accounts` (DS-07 §6.1, décisions n° 78 et 87) : personne physique majeure,
 * délégation et gouvernorat cohérents, accès copiés (aucun e-mail), une image de CIN envoyée avec
 * `token` (décision n° 88 ; sans jeton, un identifiant de fichier inconnu).
 */
/** Identifiant de l'appelant s'il a `accounts` Validation, sinon `undefined` */
async function approverSelf(api: TestApi, token: string): Promise<string | undefined> {
  const me = await call<{ id: string; permissions: Record<string, string> }>(api, 'GET', '/me', {
    token,
  });
  return me.body.permissions?.accounts === 'APPROVE' ? me.body.id : undefined;
}

export async function accountBody(
  api: TestApi,
  branchId: string,
  overrides: Record<string, unknown> = {},
  token?: string,
): Promise<Record<string, unknown>> {
  const fileId =
    token && !('documents' in overrides) ? await uploadDocument(api, token) : randomUUID();
  const delegation = await api.prisma.delegation.findFirstOrThrow({
    where: { archivedAt: null },
    orderBy: { name: 'asc' },
  });
  // Décision n° 93 : avec `accounts` Validation, le responsable est obligatoire ; l'appelant
  // (Super Admin, Directeur Commercial) se désigne lui-même. Un commercial l'est d'office.
  const salesRep =
    token && !('salesRepId' in overrides) ? await approverSelf(api, token) : undefined;
  return {
    branchId,
    ...(salesRep && { salesRepId: salesRep }),
    governorateId: delegation.governorateId,
    delegationId: delegation.id,
    ownerName: 'Sami Ben Salah',
    businessName: 'Boutique Test',
    address: '12 rue de la République',
    ...freshIdentifiers(),
    fiscalType: 'INDIVIDUAL',
    cin: '01234567',
    birthDate: '1990-05-17',
    clientType: 'E_COMMERCE',
    billingMode: 'DIRECT',
    deliveryCostMillimes: 7000,
    returnCostMillimes: 3500,
    mediumSupplementMillimes: 3000,
    largeSupplementMillimes: 6000,
    payoutMethod: 'CASH',
    pickupAddress: { address: '12 rue de la République', delegationId: delegation.id },
    credentialsDelivery: 'COPY',
    documents: [{ kind: 'CIN', fileId }],
    ...overrides,
  };
}
