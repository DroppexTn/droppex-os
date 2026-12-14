import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterPrisma } from '@nestjs-cls/transactional-adapter-prisma';
import type { PrismaService } from './prisma.service.js';

/**
 * Accès à la base dans la transaction en cours (règle d'or n° 3 : une action métier = une transaction).
 * Une méthode marquée `@Transactional()` ouvre la transaction ; `tx.tx` la retrouve partout en dessous.
 */
export type PrismaTransactionHost = TransactionHost<TransactionalAdapterPrisma<PrismaService>>;
export { TransactionHost, Transactional } from '@nestjs-cls/transactional';
