import { getQueueToken } from '@nestjs/bullmq';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import type { Job, Queue } from 'bullmq';
import {
  SCHEDULE_TIMEZONE,
  SCHEDULED_TASK,
  type ScheduledTaskOptions,
} from './scheduled-task.decorator.js';
import { QUEUES } from './queues.js';

type Handler = () => Promise<unknown>;
type SchedulerQueue = Pick<Queue, 'upsertJobScheduler' | 'getJobSchedulers' | 'removeJobScheduler'>;

/**
 * Tâches programmées (DAT §9), dans le worker seulement.
 * Au démarrage : enregistre chaque `@ScheduledTask` comme planification BullMQ de la file `scheduled`
 * (une seule tâche par échéance, même avec plusieurs workers) et retire celles qui ne sont plus déclarées.
 */
@Injectable()
export class SchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Scheduler');
  private tasks?: Map<string, { options: ScheduledTaskOptions; handler: Handler }>;

  constructor(
    @Inject(getQueueToken(QUEUES.scheduled)) private readonly queue: SchedulerQueue,
    @Inject(DiscoveryService) private readonly discovery: DiscoveryService,
    @Inject(MetadataScanner) private readonly scanner: MetadataScanner,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const tasks = this.getTasks();
    for (const [id, { options }] of tasks) {
      const repeat =
        options.every === undefined
          ? { pattern: options.pattern, tz: SCHEDULE_TIMEZONE }
          : { every: options.every };
      await this.queue.upsertJobScheduler(id, repeat, { name: id });
    }
    for (const scheduler of await this.queue.getJobSchedulers()) {
      const id = scheduler.key;
      if (!tasks.has(id)) {
        await this.queue.removeJobScheduler(id);
        this.logger.log(`Planification retirée : ${id}`);
      }
    }
    this.logger.log(`${tasks.size} tâche(s) programmée(s)`);
  }

  /** Exécute la tâche nommée par le job. Un nom inconnu échoue : le job reste dans la file des échecs. */
  async run(job: Pick<Job, 'name'>): Promise<unknown> {
    const task = this.getTasks().get(job.name);
    if (!task) throw new Error(`Tâche programmée inconnue : ${job.name}`);
    return task.handler();
  }

  /**
   * Recherche des `@ScheduledTask`, faite au premier besoin : les workers BullMQ démarrent
   * avant l'initialisation de ce module, mais toutes les instances existent déjà.
   */
  private getTasks(): Map<string, { options: ScheduledTaskOptions; handler: Handler }> {
    if (this.tasks) return this.tasks;
    const tasks = new Map<string, { options: ScheduledTaskOptions; handler: Handler }>();
    for (const wrapper of this.discovery.getProviders()) {
      const instance: unknown = wrapper.instance;
      if (!instance || typeof instance !== 'object' || !wrapper.isDependencyTreeStatic()) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const method of this.scanner.getAllMethodNames(prototype)) {
        const options = this.reflector.get<ScheduledTaskOptions | undefined>(
          SCHEDULED_TASK,
          prototype[method] as Handler,
        );
        if (!options) continue;
        if (tasks.has(options.id))
          throw new Error(`Tâche programmée déclarée deux fois : ${options.id}`);
        const target = instance as Record<string, Handler>;
        tasks.set(options.id, { options, handler: () => target[method]!.call(instance) });
      }
    }
    this.tasks = tasks;
    return tasks;
  }
}
