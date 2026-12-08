import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { PrincipalCache } from '../application/principal-cache.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';

export interface UserSummary {
  id: string;
  displayName: string;
  audience: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
  active: boolean;
}

/** Façade du module `identity` (DAT §5, §6) : seul point d'entrée des autres modules. */
@Injectable()
export class IdentityFacade {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async getUserSummary(userId: string): Promise<UserSummary | null> {
    const user = await this.repository.findWithRights(userId);
    return user
      ? {
          id: user.id,
          displayName: user.displayName,
          audience: user.audience,
          active: user.status === 'ACTIVE',
        }
      : null;
  }

  /**
   * Coupe un compte et toutes ses sessions (DAT §10 : « Désactiver la fiche coupe le compte et ses
   * sessions »). Pour `hr`, quand la fiche employé existera.
   */
  async disableUser(userId: string): Promise<void> {
    const families = await this.disableInTransaction(userId);
    await this.cache.invalidate(userId);
    await this.cache.markFamiliesRevoked(families);
  }

  @Transactional()
  private async disableInTransaction(userId: string): Promise<string[]> {
    const user = await this.repository.findWithRights(userId);
    if (!user) throw Errors.notFound();
    const families = await this.repository.activeFamilies(userId);
    await this.repository.disableUser(userId, this.clock.now());
    await this.audit.record({
      action: 'identity.user.disabled',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status },
      after: { status: 'DISABLED' },
    });
    return families;
  }
}
