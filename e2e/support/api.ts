// Création de données par l'API (plus rapide que l'écran, déjà vérifié par ses propres tests).
import { type APIRequestContext, expect, type TestInfo } from '@playwright/test';
import { ACCOUNTS, API_URL } from './env.ts';
import { viewportName } from './fixtures.ts';

/** Image PNG valide de 1 × 1 pixel (réencodée par le serveur, décision n° 88) */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
export const image = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/** Préfixe de téléphone propre à chaque taille d'écran (les trois tailles tournent en parallèle) */
export const phonePrefix = (testInfo: TestInfo) =>
  ({ desktop: '2', tablet: '5', mobile: '9' })[viewportName(testInfo)] ?? '2';

const url = (path: string) => `${API_URL}/api/v1${path}`;

/** Session d'API de l'admin des tests, depuis le back-office (décision n° 52) */
export async function adminApi(request: APIRequestContext) {
  const login = await request.post(url('/auth/login'), {
    headers: { 'X-Droppex-Client': 'backoffice' },
    data: { identifier: ACCOUNTS.admin.identifier, password: ACCOUNTS.admin.password },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const get = async <T>(path: string): Promise<T> => {
    const response = await request.get(url(path), { headers });
    expect(response.ok(), path).toBe(true);
    return (await response.json()) as T;
  };
  return { headers, get, url };
}

export interface ClientAccountInput {
  businessName: string;
  ownerName?: string;
  /** 8 chiffres ; sinon un numéro unique est tiré */
  phone?: string;
  /** Sans e-mail : connexion par le téléphone seulement (décision n° 98) */
  email?: string | null;
  /** Dropship Lite par défaut ; Pro Sender pour les boutiques (DS-04 §10, décision n° 104) */
  offer?: 'LITE' | 'PRO';
}

export interface ClientAccount {
  id: string;
  businessName: string;
  ownerName: string;
  phone: string;
  email: string | null;
  /** Mot de passe provisoire du propriétaire, renvoyé une seule fois (décision n° 70) */
  password: string;
}

/**
 * Crée un compte client Lite (ou Pro avec `offer`) : personne physique, image de CIN, hub SOUSSE,
 * l'admin pour commercial responsable, accès du propriétaire **copiés** : renvoie le mot de passe
 * provisoire, pour se connecter au portail (décisions n° 70 et 98).
 */
export async function createClientAccount(
  request: APIRequestContext,
  testInfo: TestInfo,
  input: ClientAccountInput,
): Promise<ClientAccount> {
  const admin = await adminApi(request);
  const branch = (await admin.get<{ id: string; code: string }[]>('/branches')).find(
    (b) => b.code === 'SOUSSE',
  )!;
  const [delegation] = await admin.get<{ id: string; governorateId: string }[]>(
    '/geo/governorates/SOUSSE/delegations',
  );
  const rep = (await admin.get<{ id: string; name: string }[]>('/accounts/sales-reps')).find(
    (r) => r.name === ACCOUNTS.admin.name,
  )!;
  const upload = await request.post(admin.url('/accounts/files'), {
    headers: admin.headers,
    multipart: { file: image('cin.png') },
  });
  expect(upload.ok()).toBe(true);
  const { fileId } = await upload.json();

  const phone =
    input.phone ??
    `${phonePrefix(testInfo)}${String(Date.now() + Math.floor(Math.random() * 1000)).slice(-7)}`;
  const ownerName = input.ownerName ?? 'Sami Ben Salah';
  const email =
    input.email === undefined
      ? `${input.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@droppex.test`
      : input.email;
  const response = await request.post(admin.url('/accounts'), {
    headers: admin.headers,
    data: {
      branchId: branch.id,
      salesRepId: rep.id,
      governorateId: delegation!.governorateId,
      delegationId: delegation!.id,
      ownerName,
      businessName: input.businessName,
      address: '12 rue de la République',
      phone1: phone,
      ...(email ? { email } : {}),
      offer: input.offer ?? 'LITE',
      fiscalType: 'INDIVIDUAL',
      cin: '01234567',
      birthDate: '1990-05-17',
      clientType: 'E_COMMERCE',
      billingMode: 'DIRECT',
      deliveryCostMillimes: 8000,
      returnCostMillimes: 3000,
      // Décision n° 99 : suppléments de taille Moyen et Grand, plus de taille par défaut
      mediumSupplementMillimes: 3000,
      largeSupplementMillimes: 6000,
      payoutMethod: 'CASH',
      pickupAddress: { address: '12 rue de la République', delegationId: delegation!.id },
      credentialsDelivery: 'COPY',
      documents: [{ kind: 'CIN', fileId }],
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const body = (await response.json()) as { account: { id: string }; password: string | null };
  expect(body.password, 'mot de passe provisoire copié').toBeTruthy();
  return {
    id: body.account.id,
    businessName: input.businessName,
    ownerName,
    phone,
    email,
    password: body.password!,
  };
}
