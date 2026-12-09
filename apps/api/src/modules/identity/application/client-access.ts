import { DomainError } from '../../../core/errors/domain-error.js';
import { audienceAllowed, type ClientApp } from '../domain/client-apps.js';

/** Décision n° 52 : le back-office refuse les comptes qui ne sont pas du personnel. */
export const staffOnly = () =>
  new DomainError('AUTH_STAFF_ONLY', 403, 'Espace réservé au personnel Droppex');

export function assertAudienceAllowed(app: ClientApp, audience: string): void {
  if (!audienceAllowed(app, audience)) throw staffOnly();
}
