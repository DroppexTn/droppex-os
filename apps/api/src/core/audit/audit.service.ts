import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';
import { TransactionHost, type PrismaTransactionHost } from '../database/transactions.js';
import { CONTEXT_KEYS } from '../request-context/request-context.js';

export interface AuditEntry {
  /** `module.objet.action_au_passé` (DAT §17) */
  action: string;
  targetType?: string;
  targetId?: string;
  /** Jamais de mot de passe, de secret ni de donnée personnelle inutile (DAT §11) */
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  /** Auteur explicite quand aucune session n'existe encore (connexion) */
  actorUserId?: string | null;
}

/**
 * Journal d'audit (DAT §7, §11) : écrit dans la transaction de l'action, donc jamais perdu ni orphelin.
 * Auteur et empreinte IP viennent du contexte de la requête.
 */
@Injectable()
export class AuditService {
  constructor(
    @Inject(TransactionHost) private readonly txHost: PrismaTransactionHost,
    @Inject(ClsService) private readonly cls: ClsService,
  ) {}

  async record(entry: AuditEntry): Promise<void> {
    const principal = this.cls.isActive()
      ? this.cls.get<Principal | undefined>(CONTEXT_KEYS.principal)
      : undefined;
    const ipHash = this.cls.isActive()
      ? this.cls.get<string | undefined>(CONTEXT_KEYS.ipHash)
      : undefined;
    await this.txHost.tx.auditLog.create({
      data: {
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        before: entry.before,
        after: entry.after,
        actorUserId:
          entry.actorUserId !== undefined ? entry.actorUserId : (principal?.userId ?? null),
        ipHash,
      },
    });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
