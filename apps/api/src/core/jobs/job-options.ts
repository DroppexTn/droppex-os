import type { DefaultJobOptions } from 'bullmq';

/**
 * Options par défaut de toute tâche (DAT §9, circuit des événements, étape 4) :
 * nouvelles tentatives avec un délai croissant, puis la tâche reste dans la file des échecs
 * pour être relancée par un administrateur. Réglages techniques, pas des valeurs « ex. » des cahiers.
 * Une file ou une tâche peut les remplacer.
 */
export const defaultJobOptions = {
  attempts: 5,
  // 2 s, 4 s, 8 s, 16 s entre les tentatives
  backoff: { type: 'exponential', delay: 2_000 },
  // Tâches réussies gardées 24 h (1 000 au plus par file) pour le suivi
  removeOnComplete: { age: 86_400, count: 1_000 },
  // Tâches en échec jamais effacées : c'est la file des échecs
  removeOnFail: false,
} satisfies DefaultJobOptions;

/** Préfixe des clés Redis de BullMQ. */
export const JOBS_PREFIX = 'droppex';
