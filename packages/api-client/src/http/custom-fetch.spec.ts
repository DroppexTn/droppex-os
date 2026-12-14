import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from './configure';
import { customFetch } from './custom-fetch';
import { ApiProblem, parseRetryAfter } from './problem';

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

describe('customFetch', () => {
  let token: string | null;
  let refreshSession: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  let onSessionLost: ReturnType<typeof vi.fn<() => void>>;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    token = 'old';
    refreshSession = vi.fn(async () => {
      token = 'new';
      return true;
    });
    onSessionLost = vi.fn();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    configureApiClient({
      baseUrl: 'http://api',
      getAccessToken: () => token,
      refreshSession,
      getLanguage: () => 'en',
      onSessionLost,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('envoie le jeton, la langue et le cookie seulement sur /auth/*', async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: true }));
    await customFetch('/api/v1/me', { method: 'GET' });
    await customFetch('/api/v1/auth/refresh', { method: 'POST', body: '{}' });
    const [meUrl, meInit] = fetchMock.mock.calls[0]!;
    expect(meUrl).toBe('http://api/api/v1/me');
    const meHeaders = new Headers(meInit?.headers);
    expect(meHeaders.get('Authorization')).toBe('Bearer old');
    expect(meHeaders.get('Accept-Language')).toBe('en');
    expect(meInit?.credentials).toBe('omit');
    expect(fetchMock.mock.calls[1]![1]?.credentials).toBe('include');
  });

  it('décision n° 52 : annonce le back-office dans X-Droppex-Client quand il est configuré', async () => {
    fetchMock.mockImplementation(async () => json(200, { ok: true }));
    await customFetch('/api/v1/me', { method: 'GET' });
    expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).get('X-Droppex-Client')).toBeNull();

    configureApiClient({
      baseUrl: 'http://api',
      getAccessToken: () => token,
      refreshSession,
      getLanguage: () => 'en',
      onSessionLost,
      clientApp: 'backoffice',
    });
    await customFetch('/api/v1/auth/login', { method: 'POST', body: '{}' });
    expect(new Headers(fetchMock.mock.calls[1]![1]?.headers).get('X-Droppex-Client')).toBe(
      'backoffice',
    );
  });

  it('décision n° 50 : un 401 renouvelle la session une seule fois pour des requêtes parallèles, puis rejoue', async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === 'Bearer new'
        ? json(200, { ok: true })
        : json(401, { code: 'AUTH_REQUIRED', title: 'x' });
    });
    const results = await Promise.all([
      customFetch<{ ok: boolean }>('/api/v1/me'),
      customFetch<{ ok: boolean }>('/api/v1/admin/roles'),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(refreshSession).toHaveBeenCalledTimes(1);
    expect(onSessionLost).not.toHaveBeenCalled();
  });

  it('signale la session perdue si le renouvellement échoue', async () => {
    refreshSession.mockResolvedValue(false);
    fetchMock.mockImplementation(async () => json(401, { code: 'AUTH_REQUIRED', title: 'x' }));
    await expect(customFetch('/api/v1/me')).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(onSessionLost).toHaveBeenCalledTimes(1);
  });

  it('ne renouvelle pas la session sur les routes /auth/*', async () => {
    fetchMock.mockResolvedValue(json(401, { code: 'AUTH_INVALID_CREDENTIALS', title: 'x' }));
    await expect(customFetch('/api/v1/auth/login', { method: 'POST' })).rejects.toBeInstanceOf(
      ApiProblem,
    );
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('lit problem+json, errors[] et Retry-After', async () => {
    fetchMock.mockResolvedValue(
      json(
        429,
        { code: 'AUTH_LOCKED', title: 'Locked', errors: [{ path: 'x', message: 'm' }] },
        { 'Retry-After': '42' },
      ),
    );
    const error = await customFetch('/api/v1/auth/login').catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 429,
      code: 'AUTH_LOCKED',
      title: 'Locked',
      retryAfter: 42,
      errors: [{ path: 'x', message: 'm' }],
    });
  });

  it('transforme une panne réseau en NETWORK_ERROR et une réponse 204 en undefined', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(customFetch('/api/v1/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(customFetch('/api/v1/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('donne UNKNOWN pour un corps d’erreur illisible', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 502 }));
    await expect(customFetch('/api/v1/me')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' });
  });

  it('décision n° 89 : un 413 ou un 415 en HTML (proxy devant l’API) garde le code de son statut', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>413</html>', { status: 413 }));
    await expect(customFetch('/api/v1/accounts/files')).rejects.toMatchObject({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
    fetchMock.mockResolvedValueOnce(new Response('<html>415</html>', { status: 415 }));
    await expect(customFetch('/api/v1/accounts/files')).rejects.toMatchObject({
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  });

  it('décision n° 89 : un FormData part sans Content-Type JSON (le navigateur pose le multipart)', async () => {
    fetchMock.mockImplementation(async () => json(201, { fileId: 'f' }));
    const form = new FormData();
    form.append('file', new Blob(['x'], { type: 'image/png' }), 'cin.png');
    await customFetch('/api/v1/accounts/files', { method: 'POST', body: form });
    expect(new Headers(fetchMock.mock.calls[0]![1]?.headers).get('Content-Type')).toBeNull();
    expect(fetchMock.mock.calls[0]![1]?.body).toBe(form);
  });

  it('rend le contenu d’un fichier en Blob, sans le lire comme du JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }),
    );
    const blob = await customFetch<Blob>('/api/v1/accounts/a/documents/d/content');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(4);
  });

  it('lit toujours le JSON et le problem+json', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"a":1}', {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
    );
    await expect(customFetch('/api/v1/me')).resolves.toEqual({ a: 1 });
  });
});

describe('parseRetryAfter', () => {
  it('accepte des secondes ou une date HTTP', () => {
    expect(parseRetryAfter('10')).toBe(10);
    expect(parseRetryAfter(null)).toBeNull();
    const now = Date.parse('2026-12-09T10:00:00Z');
    expect(parseRetryAfter('Wed, 09 Dec 2026 10:00:30 GMT', now)).toBe(30);
  });
});
