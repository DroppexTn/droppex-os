/**
 * Files BullMQ du DAT §9 (« Files de tâches »). Toujours passer par cette constante,
 * jamais un nom de file écrit à la main.
 *
 * Priorité entre files (DAT §9) : réglée par la concurrence des workers de chaque file
 * (`@Processor(QUEUES.x, { concurrency })`), la plus forte pour `driver-push`.
 */
export const QUEUES = {
  /** Distribution des événements de l'outbox aux consommateurs. Priorité haute. */
  events: 'events',
  /** Messages FCM prioritaires au livreur. Priorité très haute. */
  driverPush: 'driver-push',
  /** SMS, WhatsApp, e-mail, notifications in-app, avec limite par fournisseur. Normale. */
  notifications: 'notifications',
  /** PDF (bordereaux, manifestes, Runsheets, factures, contrats, reçus). Normale. */
  documents: 'documents',
  /** Import Excel, exports Etat_Client.xlsx et ERP. Basse. */
  importsExports: 'imports-exports',
  /** Messages vers les boutiques en ligne. Basse. */
  webhooks: 'webhooks',
  /** Règles liées au temps (heure de Tunisie). Selon la règle. */
  scheduled: 'scheduled',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
