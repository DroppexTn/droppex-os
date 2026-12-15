import { Global, Inject, Injectable, Logger, Module } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { CryptoService } from '../crypto/crypto.service.js';
import { PrismaService } from '../database/prisma.service.js';
import type { ProblemDetails } from '../errors/problem-details.filter.js';

/**
 * Au-delà, une réservation est tenue pour abandonnée (serveur arrêté pendant la requête) et une
 * nouvelle tentative de la même clé peut la reprendre. Délai technique, pas une valeur des cahiers.
 */
export const IDEMPOTENCY_ABANDON_AFTER_MS = 2 * 60_000;
/** Durée de garde d'une clé et de sa réponse, purgée ensuite chaque nuit. Délai technique. */
export const IDEMPOTENCY_RETENTION_MS = 24 * 60 * 60_000;

/** Réservation détenue par la requête en cours ; `lockedAt` en est le jeton. */
export interface IdempotencyReservation {
  scope: string;
  key: string;
  lockedAt: Date;
}

/** Réponse enregistrée : un corps (2xx) ou un refus métier (409, 422). */
export type StoredResponse =
  | { status: number; body: unknown }
  | { status: number; problem: ProblemDetails; headers: Record<string, string> };

export type ReserveOutcome =
  | { kind: 'reserved'; reservation: IdempotencyReservation }
  | { kind: 'replay'; response: StoredResponse }
  | { kind: 'in-progress' }
  | { kind: 'reused' };

/**
 * Clés `Idempotency-Key` (`platform.idempotency_keys`, DAT §7, §12). La réservation est validée
 * **avant** l'action, hors de sa transaction : une seconde requête de la même clé la voit tout de
 * suite. La réponse est enregistrée après la réponse de l'action, chiffrée (elle peut porter un mot
 * de passe provisoire).
 */
@Injectable()
export class IdempotencyStore {
  private readonly logger = new Logger(IdempotencyStore.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async reserve(
    scope: string,
    key: string,
    requestHash: string,
    attempt = 0,
  ): Promise<ReserveOutcome> {
    const now = this.clock.now();
    // INSERT … ON CONFLICT DO NOTHING : une seule requête obtient la réservation
    const { count } = await this.prisma.idempotencyKey.createMany({
      data: [{ scope, key, requestHash, lockedAt: now, createdAt: now }],
      skipDuplicates: true,
    });
    if (count === 1) return { kind: 'reserved', reservation: { scope, key, lockedAt: now } };

    const row = await this.prisma.idempotencyKey.findUnique({
      where: { scope_key: { scope, key } },
    });
    // Libérée entre-temps (la première requête a échoué) : nouvelle tentative de réservation
    if (!row)
      return attempt < 2
        ? this.reserve(scope, key, requestHash, attempt + 1)
        : { kind: 'in-progress' };
    if (row.requestHash !== requestHash) return { kind: 'reused' };
    if (row.status === 'COMPLETED' && row.responseBodyEnc !== null) {
      return {
        kind: 'replay',
        response: JSON.parse(this.crypto.decrypt(row.responseBodyEnc)) as StoredResponse,
      };
    }
    if (now.getTime() - row.lockedAt.getTime() < IDEMPOTENCY_ABANDON_AFTER_MS)
      return { kind: 'in-progress' };
    // Réservation abandonnée : reprise par cette requête, si personne ne l'a reprise avant elle
    const taken = await this.prisma.idempotencyKey.updateMany({
      where: { scope, key, status: 'IN_PROGRESS', lockedAt: row.lockedAt },
      data: { lockedAt: now },
    });
    return taken.count === 1
      ? { kind: 'reserved', reservation: { scope, key, lockedAt: now } }
      : { kind: 'in-progress' };
  }

  /** Enregistre la réponse ; un échec n'empêche jamais la réponse de partir (journalisé). */
  async complete(reservation: IdempotencyReservation, response: StoredResponse): Promise<void> {
    try {
      await this.prisma.idempotencyKey.updateMany({
        where: { ...this.owned(reservation), status: 'IN_PROGRESS' },
        data: {
          status: 'COMPLETED',
          responseStatus: response.status,
          responseBodyEnc: this.crypto.encrypt(JSON.stringify(response)),
          completedAt: this.clock.now(),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Réponse non enregistrée : ${error instanceof Error ? error.name : 'erreur'}`,
      );
    }
  }

  /** Libère la clé : l'action n'a rien changé, une nouvelle tentative la refera. */
  async release(reservation: IdempotencyReservation): Promise<void> {
    try {
      await this.prisma.idempotencyKey.deleteMany({
        where: { ...this.owned(reservation), status: 'IN_PROGRESS' },
      });
    } catch (error) {
      this.logger.warn(`Clé non libérée : ${error instanceof Error ? error.name : 'erreur'}`);
    }
  }

  /** Retire les clés plus anciennes que leur durée de garde ; renvoie leur nombre. */
  async purge(): Promise<number> {
    const before = new Date(this.clock.now().getTime() - IDEMPOTENCY_RETENTION_MS);
    const { count } = await this.prisma.idempotencyKey.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return count;
  }

  private owned(reservation: IdempotencyReservation) {
    return { scope: reservation.scope, key: reservation.key, lockedAt: reservation.lockedAt };
  }
}

@Global()
@Module({ providers: [IdempotencyStore], exports: [IdempotencyStore] })
export class IdempotencyModule {}
