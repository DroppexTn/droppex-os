import { Module } from '@nestjs/common';
import { CoreModule } from './core/core.module.js';
import { RealtimeGateway } from './core/realtime/realtime.gateway.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [CoreModule],
  controllers: [HealthController],
  providers: [RealtimeGateway],
})
export class ApiModule {}
