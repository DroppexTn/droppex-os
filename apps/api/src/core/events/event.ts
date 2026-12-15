import { SetMetadata } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';

/** Objet concerné par un événement (DAT §9) : type, identifiant, référence métier, version. */
export interface EventAggregate {
  type: string;
  id: string;
  ref?: string | null;
  /** Version de l'objet après l'action ; absente quand l'objet n'existe plus (suppression) */
  version?: number | null;
}

/** Périmètre de l'objet (DAT §9) : agence, compte, Office. */
export interface EventScope {
  branchId?: string | null;
  accountId?: string | null;
  officeId?: string | null;
}

/**
 * Événement à publier dans la transaction de l'action (règle d'or n° 4). Auteur, identifiant de
 * corrélation et date sont ajoutés par `EventsService.publish`.
 */
export interface NewEvent<P extends Prisma.InputJsonObject = Prisma.InputJsonObject> {
  /** `module.objet.action_au_passé` (DAT §17), par exemple `accounts.account.created` */
  type: string;
  /** Version du format du contenu (1 par défaut) : une forme nouvelle est publiée à côté de l'ancienne */
  version?: number;
  aggregate: EventAggregate;
  scope?: EventScope;
  /** Contenu court : identifiants, états, versions ; jamais de donnée personnelle inutile */
  payload: P;
}

/** Événement tel qu'un consommateur le reçoit, relu dans `platform.outbox` (DAT §9). */
export interface PublishedEvent<P = unknown> {
  id: string;
  type: string;
  version: number;
  occurredAt: Date;
  aggregate: { type: string; id: string; ref: string | null; version: number | null };
  scope: { branchId: string | null; accountId: string | null; officeId: string | null };
  actorUserId: string | null;
  correlationId: string | null;
  payload: P;
}

export const EVENT_CONSUMER = 'droppex:event-consumer';

export interface EventConsumerOptions {
  /**
   * Nom stable et unique du consommateur, forme `module.usage` (`accounts.realtime`). Il sert
   * d'anti-doublon (`processed_events`) : le changer fait retraiter les événements encore en file.
   */
  consumer: string;
  /** Types d'événements écoutés */
  events: readonly string[];
}

/**
 * Déclare une méthode d'un fournisseur du worker comme consommateur d'événements (DAT §9).
 * Elle reçoit un `PublishedEvent` et tourne dans une transaction qui enregistre aussi
 * `(consommateur, événement)` dans `processed_events` : un événement n'est traité qu'une fois.
 * Elle doit rester courte ; un travail long ajoute une tâche dans la file qui lui revient.
 */
export const OnEvent = (options: EventConsumerOptions): MethodDecorator =>
  SetMetadata(EVENT_CONSUMER, options);
