import { Module } from '@nestjs/common';
import { AuditModule } from './audit/audit.service.js';
import { AuthModule } from './auth/auth.module.js';
import { ClockModule } from './clock/clock.js';
import { ConfigModule } from './config/config.module.js';
import { CryptoModule } from './crypto/crypto.service.js';
import { DatabaseModule } from './database/database.module.js';
import { EventsModule } from './events/events.service.js';
import { IdempotencyModule } from './idempotency/idempotency.store.js';
import { FilesModule } from './files/files.service.js';
import { JobsModule } from './jobs/jobs.module.js';
import { MailModule } from './mail/mail.module.js';
import { PushModule } from './push/push.module.js';
import { RateLimitModule } from './rate-limit/rate-limiter.service.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { RedisModule } from './redis/redis.module.js';
import { RequestContextModule } from './request-context/request-context.module.js';
import { SettingsModule } from './settings/settings.service.js';
import { StorageModule } from './storage/storage.module.js';

/** Socle commun à l'API et au worker. */
@Module({
  imports: [
    ConfigModule,
    ClockModule,
    CryptoModule,
    DatabaseModule,
    RequestContextModule,
    RedisModule,
    StorageModule,
    FilesModule,
    JobsModule,
    RealtimeModule,
    PushModule,
    MailModule,
    SettingsModule,
    AuditModule,
    EventsModule,
    IdempotencyModule,
    RateLimitModule,
    AuthModule,
  ],
})
export class CoreModule {}
