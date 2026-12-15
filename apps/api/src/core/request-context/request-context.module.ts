import { randomUUID } from 'node:crypto';
import { ClsPluginTransactional } from '@nestjs-cls/transactional';
import { TransactionalAdapterPrisma } from '@nestjs-cls/transactional-adapter-prisma';
import type { Request } from 'express';
import { ClsModule } from 'nestjs-cls';
import { CryptoModule, CryptoService } from '../crypto/crypto.service.js';
import { DatabaseModule } from '../database/database.module.js';
import { PrismaService } from '../database/prisma.service.js';
import { CONTEXT_KEYS } from './request-context.js';

/**
 * Contexte par requête (nestjs-cls) et transaction partagée (`@Transactional()`, règle d'or n° 3).
 * L'adresse IP n'est gardée que sous forme d'empreinte HMAC (DAT §11).
 */
export const RequestContextModule = ClsModule.forRootAsync({
  global: true,
  imports: [CryptoModule],
  inject: [CryptoService],
  useFactory: (crypto: CryptoService) => ({
    middleware: {
      mount: true,
      setup: (cls, req: Request) => {
        if (req.ip) cls.set(CONTEXT_KEYS.ipHash, crypto.hmac(req.ip));
        cls.set(CONTEXT_KEYS.correlationId, randomUUID());
      },
    },
  }),
  plugins: [
    new ClsPluginTransactional({
      imports: [DatabaseModule],
      adapter: new TransactionalAdapterPrisma({ prismaInjectionToken: PrismaService }),
    }),
  ],
});
