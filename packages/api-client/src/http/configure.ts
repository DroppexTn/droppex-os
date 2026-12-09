/**
 * Branchement du client sur l'application (session, langue). Le client ne garde aucun jeton :
 * le jeton d'accès vit en mémoire dans l'application (DAT §10), le jeton de renouvellement
 * dans un cookie HttpOnly que seul le navigateur voit.
 */
export interface ApiClientConfig {
  /** Adresse de l'API sans `/api/v1` (ex. http://localhost:3000) */
  baseUrl: string;
  /** Jeton d'accès courant, ou null hors session */
  getAccessToken: () => string | null;
  /**
   * Renouvelle la session (`POST /auth/refresh`) et enregistre le nouveau jeton ; renvoie false
   * si la session est perdue. Appelé une seule fois pour plusieurs requêtes refusées en même temps.
   */
  refreshSession: () => Promise<boolean>;
  /** Langue d'interface envoyée dans `Accept-Language` (titres d'erreur traduits) */
  getLanguage: () => string;
  /** Session perdue après un renouvellement refusé */
  onSessionLost: () => void;
  /**
   * Application qui appelle, envoyée dans `X-Droppex-Client` (décision n° 52 : `backoffice` = cookie de
   * session à part et comptes du personnel seulement). Absente : portail.
   */
  clientApp?: 'backoffice';
}

let current: ApiClientConfig | null = null;

export function configureApiClient(config: ApiClientConfig): void {
  current = config;
}

export function apiClientConfig(): ApiClientConfig {
  if (!current) throw new Error('configureApiClient() doit être appelé au démarrage');
  return current;
}
