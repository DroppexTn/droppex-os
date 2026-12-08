import { Global, Module } from '@nestjs/common';
import { REALTIME_AUTHENTICATOR, denyAllAuthenticator } from './realtime-authenticator.js';
import { RealtimePublisher } from './realtime-publisher.service.js';

/** Publication temps réel, partagée par l'API et le worker. La passerelle n'existe que dans l'API. */
@Global()
@Module({
  providers: [
    RealtimePublisher,
    { provide: REALTIME_AUTHENTICATOR, useValue: denyAllAuthenticator },
  ],
  exports: [RealtimePublisher, REALTIME_AUTHENTICATOR],
})
export class RealtimeModule {}
