import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { FilesService } from '../../../core/files/files.service.js';
import type { SubAccountDto } from '../api/sub-accounts.schemas.js';
import { AccountErrors } from '../domain/account-errors.js';
import { canSeeSubAccount, visibleSubAccountIds } from '../domain/sub-account-rules.js';
import {
  logoFileIds,
  SubAccountsRepository,
  toSubAccountDto,
  type SubAccountRow,
} from '../infrastructure/sub-accounts.repository.js';

/**
 * Lecture des boutiques d'un compte Pro (DS-04 §10.1), permise quelle que soit l'offre du compte
 * (décision n° 105 : gelées en Lite, pas cachées). Le compte a déjà été résolu par l'appelant
 * (`AccountResolver`) ; ici s'applique l'affectation du membre (DS-04 §3.1 ligne 9).
 */
@Injectable()
export class SubAccountQueries {
  constructor(
    @Inject(SubAccountsRepository) private readonly repository: SubAccountsRepository,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async list(actor: Principal, accountId: string): Promise<SubAccountDto[]> {
    const rows = await this.repository.listByAccount(
      accountId,
      visibleSubAccountIds(actor.scope.subAccountIds),
    );
    const files = await this.files.describe(logoFileIds(rows));
    return rows.map((row) => toSubAccountDto(row, files));
  }

  /** Logo d'une boutique visible ; 404 sans logo */
  async logoContent(
    actor: Principal,
    accountId: string,
    id: string,
  ): Promise<{ stream: Readable; mime: string; size: number }> {
    const row = await this.findVisible(actor, accountId, id);
    if (!row.logoFileId) throw AccountErrors.subAccountNotFound();
    return this.files.open(row.logoFileId);
  }

  /** Boutique du compte, non supprimée et dans l'affectation du membre ; sinon 404 */
  async findVisible(actor: Principal, accountId: string, id: string): Promise<SubAccountRow> {
    const row = await this.repository.find(accountId, id);
    if (!row || !canSeeSubAccount(actor.scope.subAccountIds, row.id)) {
      throw AccountErrors.subAccountNotFound();
    }
    return row;
  }
}
