/**
 * Application qui se connecte, annoncée par l'en-tête `X-Droppex-Client` (DAT §13, décision n° 52) :
 * `mobile` (application Livreur, jeton de renouvellement dans le corps), `backoffice` (back-office du
 * personnel, cookie de session à part), sinon `web` (portail).
 */
export const CLIENT_APP_HEADER = 'x-droppex-client';

export type ClientApp = 'web' | 'backoffice' | 'mobile';

export function parseClientApp(header: unknown): ClientApp {
  return header === 'mobile' || header === 'backoffice' ? header : 'web';
}

/**
 * Publics admis par application. Décision n° 52 : le back-office est réservé au personnel (STAFF) ;
 * le serveur refuse les autres comptes à la connexion, au code de vérification et au renouvellement.
 */
export function audienceAllowed(app: ClientApp, audience: string): boolean {
  return app !== 'backoffice' || audience === 'STAFF';
}
