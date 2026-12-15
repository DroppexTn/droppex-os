import { apiClientConfig } from './configure';
import { ApiProblem } from './problem';

/** Type d'erreur des hooks générés par Orval. */
export type ErrorType<_Error = unknown> = ApiProblem;
/** Type du corps des hooks générés par Orval. */
export type BodyType<Body> = Body;

/** Routes qui lisent ou écrivent le cookie de renouvellement (`Path=/api/v1/auth`). */
const AUTH_PATH = '/api/v1/auth/';

let refreshing: Promise<boolean> | null = null;

/**
 * Renouvelle la session une seule fois, même si plusieurs requêtes ont reçu 401 ensemble :
 * chaque renouvellement fait tourner le jeton, et rejouer l'ancien révoquerait la session.
 */
export function refreshOnce(): Promise<boolean> {
  if (!refreshing) {
    refreshing = apiClientConfig()
      .refreshSession()
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

async function send(url: string, init: RequestInit, retry: boolean): Promise<Response> {
  const config = apiClientConfig();
  const headers = new Headers(init.headers);
  const token = config.getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Accept-Language', config.getLanguage());
  if (config.clientApp) headers.set('X-Droppex-Client', config.clientApp);
  // Un `FormData` (envoi de fichier) garde le type multipart et sa limite, posés par le navigateur
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body !== undefined && init.body !== null && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const isAuthRoute = url.startsWith(AUTH_PATH);

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${url}`, {
      ...init,
      headers,
      credentials: isAuthRoute ? 'include' : 'omit',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw ApiProblem.network();
  }

  // Jeton expiré ou droits changés (`auth_version`, décision n° 50) : renouveler puis rejouer une fois
  if (response.status === 401 && retry && token && !isAuthRoute) {
    if (await refreshOnce()) return send(url, init, false);
    config.onSessionLost();
  }
  return response;
}

/**
 * Appel utilisé par tout le code généré (`orval.config.ts`) : jeton, langue, cookie sur
 * `/auth/*`, renouvellement automatique et erreurs `ApiProblem`.
 */
export async function customFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await send(url, init, true);
  if (!response.ok) throw await ApiProblem.fromResponse(response);
  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return undefined as T;
  }
  // Contenu d'un fichier (image, PDF) : rendu tel quel en `Blob`, jamais lu comme du JSON
  const type = response.headers.get('content-type') ?? '';
  if (type && !/[/+]json\b/i.test(type)) return (await response.blob()) as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
