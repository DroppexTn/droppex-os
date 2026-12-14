import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../core/auth/decorators.js';
import { zodToOpenApi } from '../core/docs/zod-to-openapi.js';
import { PrismaService } from '../core/database/prisma.service.js';
import { RedisService } from '../core/redis/redis.service.js';
import { StorageService } from '../core/storage/storage.service.js';
import { checkDependencies } from './check-dependencies.js';
import { DependencyReportSchema, LiveSchema, type DependencyReport } from './health.schemas.js';

const dependencyReport = zodToOpenApi(DependencyReportSchema);

/** Public : vérifiée par les conteneurs et les applications avant toute connexion. */
@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(PrismaService) private readonly database: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  /** État de PostgreSQL, Redis et S3 : 200 si tout répond, 503 sinon (sans détail technique). */
  @Get()
  @ApiOperation({ summary: 'État de PostgreSQL, Redis et S3' })
  @ApiOkResponse({ description: 'Tous les services répondent', schema: dependencyReport })
  @ApiServiceUnavailableResponse({
    description: 'Au moins un service ne répond pas',
    schema: dependencyReport,
  })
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
  @ApiOperation({ summary: 'Le processus répond (vérification des conteneurs)' })
  @ApiOkResponse({ schema: zodToOpenApi(LiveSchema) })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
