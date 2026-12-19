import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthGuard } from './core/auth/auth.guard.js';
import { CoreModule } from './core/core.module.js';
import { IdempotencyInterceptor } from './core/idempotency/idempotency.interceptor.js';
import { ProblemDetailsFilter } from './core/errors/problem-details.filter.js';
import { REALTIME_AUTHENTICATOR } from './core/realtime/realtime-authenticator.js';
import { RealtimeGateway } from './core/realtime/realtime.gateway.js';
import { HealthController } from './health/health.controller.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { GeoModule } from './modules/geo/geo.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { IdentityRealtimeAuthenticator } from './modules/identity/application/realtime-authenticator.service.js';
import { ShipmentsModule } from './modules/shipments/shipments.module.js';

/**
 * Serveur HTTP et temps réel. Toute route est protégée par `AuthGuard` (DAT §6, §10) sauf `@Public()` ;
 * toute erreur sort en `application/problem+json`.
 */
@Module({
  imports: [CoreModule, IdentityModule, GeoModule, AccountsModule, ShipmentsModule],
  controllers: [HealthController],
  providers: [
    RealtimeGateway,
    // Remplace l'authentificateur « tout refuser » du socle (jeton -> droits -> salles)
    { provide: REALTIME_AUTHENTICATOR, useExisting: IdentityRealtimeAuthenticator },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    // Anti-doublon des routes @Idempotent (DAT §6 étape 4) : après le garde, avant la validation
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class ApiModule {}
