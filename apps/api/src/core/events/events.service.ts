import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type { Principal } from '../auth/principal.js';
import { CLOCK, type Clock } from '../clock/clock.js';
import { TransactionHost, type PrismaTransactionHost } from '../database/transactions.js';
import { CONTEXT_KEYS } from '../request-context/request-context.js';
import type { NewEvent } from './event.js';

/**
 * Publication des événements (DAT §9, règle d'or n° 4) : une ligne dans `platform.outbox`, écrite
 * dans la transaction de l'action. Si l'action est annulée, l'événement l'est aussi ; si elle est
 * validée, le worker critique le distribue, même après une panne de Redis.
 */
@Injectable()
export class EventsService {
  constructor(
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    @Inject(ClsService) private readonly cls: ClsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async publish(event: NewEvent): Promise<void> {
    // Hors transaction, l'événement pourrait partir pour une action annulée (ou se perdre)
    if (!this.txHost.isTransactionActive()) {
      throw new Error(`Événement ${event.type} publié hors transaction`);
    }
    const active = this.cls.isActive();
    const principal = active
      ? this.cls.get<Principal | undefined>(CONTEXT_KEYS.principal)
      : undefined;
    const correlationId = active
      ? this.cls.get<string | undefined>(CONTEXT_KEYS.correlationId)
      : undefined;
    await this.txHost.tx.outboxEvent.create({
      data: {
        eventType: event.type,
        eventVersion: event.version ?? 1,
        occurredAt: this.clock.now(),
        aggregateType: event.aggregate.type,
        aggregateId: event.aggregate.id,
        aggregateRef: event.aggregate.ref ?? null,
        aggregateVersion: event.aggregate.version ?? null,
        branchId: event.scope?.branchId ?? null,
        accountId: event.scope?.accountId ?? null,
        officeId: event.scope?.officeId ?? null,
        actorUserId: principal?.userId ?? null,
        correlationId: correlationId ?? null,
        payload: event.payload,
      },
    });
  }
}

@Global()
@Module({ providers: [EventsService], exports: [EventsService] })
export class EventsModule {}
