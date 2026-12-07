import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../core/database/prisma.service.js';
import { RedisService } from '../core/redis/redis.service.js';
import { StorageService } from '../core/storage/storage.service.js';
import { checkDependencies, type DependencyReport } from './check-dependencies.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(PrismaService) private readonly database: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  /** État de PostgreSQL, Redis et S3 : 200 si tout répond, 503 sinon (sans détail technique). */
  @Get()
  async check(): Promise<DependencyReport> {
    const report = await checkDependencies(
      {
        database: () => this.database.ping(),
        redis: () => this.redis.ping(),
        storage: () => this.storage.ping(),
      },
      2_000,
    );
    if (report.status === 'error') throw new ServiceUnavailableException(report);
    return report;
  }

  /** Le processus répond, sans interroger les dépendances : vérification des conteneurs (DAT §16). */
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
