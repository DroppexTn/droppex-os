import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { Locale } from '../../../core/i18n/locale.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';

/**
 * Langue de l'interface choisie par l'utilisateur (décision n° 45) : elle le suit sur tous ses
 * appareils. Les applications n'envoient que les langues qu'elles proposent.
 */
@Injectable()
export class UpdateLocaleCommand {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Transactional()
  async execute(userId: string, locale: Locale): Promise<void> {
    const user = await this.repository.findWithRights(userId);
    if (!user) throw Errors.unauthenticated();
    if (user.locale === locale) return;
    await this.repository.updateLocale(userId, locale);
    await this.audit.record({
      action: 'identity.user.locale_changed',
      targetType: 'user',
      targetId: userId,
      before: { locale: user.locale },
      after: { locale },
    });
  }
}
