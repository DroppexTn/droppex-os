import { Inject, Injectable } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { EVENT_CONSUMER, type EventConsumerOptions, type PublishedEvent } from './event.js';

type Handler = (event: PublishedEvent) => Promise<unknown>;

/**
 * Consommateurs d'événements du worker (`@OnEvent`), retrouvés parmi les fournisseurs chargés.
 * Le relais de l'outbox crée une tâche par consommateur abonné ; le distributeur appelle sa méthode.
 */
@Injectable()
export class EventConsumers {
  private consumers?: Map<string, { events: readonly string[]; handler: Handler }>;

  constructor(
    @Inject(DiscoveryService) private readonly discovery: DiscoveryService,
    @Inject(MetadataScanner) private readonly scanner: MetadataScanner,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  /** Consommateurs abonnés à un type d'événement (aucun : l'événement est seulement marqué publié). */
  forType(type: string): string[] {
    return [...this.all()].filter(([, c]) => c.events.includes(type)).map(([name]) => name);
  }

  handler(consumer: string): Handler | undefined {
    return this.all().get(consumer)?.handler;
  }

  /** Recherche faite au premier besoin : toutes les instances existent déjà (comme `SchedulerService`). */
  private all(): Map<string, { events: readonly string[]; handler: Handler }> {
    if (this.consumers) return this.consumers;
    const consumers = new Map<string, { events: readonly string[]; handler: Handler }>();
    for (const wrapper of this.discovery.getProviders()) {
      const instance: unknown = wrapper.instance;
      if (!instance || typeof instance !== 'object' || !wrapper.isDependencyTreeStatic()) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, unknown>;
      for (const method of this.scanner.getAllMethodNames(prototype)) {
        const options = this.reflector.get<EventConsumerOptions | undefined>(
          EVENT_CONSUMER,
          prototype[method] as Handler,
        );
        if (!options) continue;
        if (consumers.has(options.consumer))
          throw new Error(`Consommateur d'événements déclaré deux fois : ${options.consumer}`);
        const target = instance as Record<string, Handler>;
        consumers.set(options.consumer, {
          events: options.events,
          handler: (event) => target[method]!.call(instance, event),
        });
      }
    }
    this.consumers = consumers;
    return consumers;
  }
}
