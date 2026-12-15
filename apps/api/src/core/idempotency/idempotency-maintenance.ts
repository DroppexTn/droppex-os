import { Inject, Injectable, Logger } from '@nestjs/common';
import { ScheduledTask } from '../jobs/scheduled-task.decorator.js';
import { IdempotencyStore } from './idempotency.store.js';

/** Ménage des clés anti-doublon (DAT §12) ; déclaré dans `WorkerModule` seulement. */
@Injectable()
export class IdempotencyMaintenance {
  private readonly logger = new Logger(IdempotencyMaintenance.name);

  constructor(@Inject(IdempotencyStore) private readonly store: IdempotencyStore) {}

  @ScheduledTask({ id: 'platform.idempotency.purge', pattern: '45 3 * * *' })
  async purge(): Promise<void> {
    const count = await this.store.purge();
    if (count > 0) this.logger.log(`Clés anti-doublon purgées : ${count}`);
  }
}
