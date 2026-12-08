import { Global, Inject, Injectable, Module } from '@nestjs/common';
import type { z } from 'zod';
import { CLOCK, type Clock } from '../clock/clock.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * Un paramètre (DAT §6 « Paramètres », règle d'or n° 7) : toute valeur « ex. » des cahiers.
 * La valeur par défaut vit dans le code, avec sa source ; une ligne de `platform.settings` la remplace.
 */
export interface SettingDefinition<T> {
  key: string;
  schema: z.ZodType<T>;
  defaultValue: T;
  /** D'où vient la valeur par défaut (section du cahier, ou « provisoire : question n° … ») */
  source: string;
}

export function defineSetting<T>(definition: SettingDefinition<T>): SettingDefinition<T> {
  return definition;
}

const CACHE_MS = 30_000;

/** Lecture des paramètres globaux, avec cache mémoire court. La saisie viendra avec `platform/settings`. */
@Injectable()
export class SettingsService {
  private readonly cache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async get<T>(definition: SettingDefinition<T>): Promise<T> {
    const now = this.clock.now();
    const cached = this.cache.get(definition.key);
    if (cached && cached.expiresAt > now.getTime()) return cached.value as T;

    const row = await this.prisma.setting.findFirst({
      where: { key: definition.key, scopeType: 'GLOBAL', effectiveFrom: { lte: now } },
      orderBy: { effectiveFrom: 'desc' },
      select: { value: true },
    });
    // Une valeur stockée invalide ne casse pas le service : la valeur par défaut s'applique
    const parsed = row ? definition.schema.safeParse(row.value) : undefined;
    const value = parsed?.success ? parsed.data : definition.defaultValue;
    this.cache.set(definition.key, { value, expiresAt: now.getTime() + CACHE_MS });
    return value;
  }

  /** Vide le cache (tests, ou après une modification). */
  clear(): void {
    this.cache.clear();
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
