import { SetMetadata } from '@nestjs/common';

export const SCHEDULED_TASK = 'droppex:scheduled-task';

/** Fuseau de toutes les tâches programmées (DAT §9 : règles en heure de Tunisie). */
export const SCHEDULE_TIMEZONE = 'Africa/Tunis';

/**
 * Tâche programmée : `id` stable (forme `module.objet.action`), qui sert de nom de planification
 * et de nom de tâche ; `pattern` cron à 5 ou 6 champs (heure de Tunisie) ou `every` en millisecondes.
 */
export type ScheduledTaskOptions = { id: string } & (
  { pattern: string; every?: never } | { every: number; pattern?: never }
);

/**
 * Déclare une méthode d'un fournisseur du worker comme tâche programmée (file `scheduled`).
 * La méthode doit pouvoir être relancée sans effet double (nouvelle tentative, exécution en retard).
 * Les valeurs « ex. » des cahiers (plages horaires, seuils) se lisent dans `settings`, pas ici.
 */
export const ScheduledTask = (options: ScheduledTaskOptions): MethodDecorator =>
  SetMetadata(SCHEDULED_TASK, options);
