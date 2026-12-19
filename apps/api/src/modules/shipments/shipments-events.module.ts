import { Module } from '@nestjs/common';
import { LabelBatchConsumer } from './application/label-batch.consumer.js';
import { ShipmentsRealtimeConsumer } from './application/shipments-realtime.consumer.js';

/**
 * Consommateurs d'événements du module (DAT §9), chargés dans le worker critique (file `events`)
 * et jamais dans l'API. Léger : ne dépend que du socle.
 */
@Module({ providers: [ShipmentsRealtimeConsumer, LabelBatchConsumer] })
export class ShipmentsEventsModule {}
