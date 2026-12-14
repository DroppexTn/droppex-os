import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { FilesService } from '../../../core/files/files.service.js';
import { canSeeBranch } from '../../../core/scope/scope.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import type {
  AccountDefaultsDto,
  AccountDto,
  AccountListQuery,
  AccountPageDto,
} from '../api/accounts.schemas.js';
import {
  AccountsRepository,
  toAccountSummaryDto,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';
import { AccountView } from './account-view.js';
import { AccountsSettings } from './accounts.settings.js';

/**
 * Lecture des comptes clients, filtrée par le périmètre (décision n° 85) : le Commercial voit les
 * comptes de ses agences ; le Directeur Commercial et le Super Admin (GLOBAL), tous.
 */
@Injectable()
export class AccountQueries {
  constructor(
    @Inject(AccountsRepository) private readonly repository: AccountsRepository,
    @Inject(AccountView) private readonly view: AccountView,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
  ) {}

  /**
   * Valeurs proposées par l'écran de création (décision n° 92) : agence par défaut seulement si
   * elle existe, est active et entre dans le périmètre ; coûts de livraison et de retour.
   */
  async defaults(actor: Principal): Promise<AccountDefaultsDto> {
    const [code, deliveryCostMillimes, returnCostMillimes] = await Promise.all([
      this.settings.get(AccountsSettings.defaultBranchCode),
      this.settings.get(AccountsSettings.defaultDeliveryCostMillimes),
      this.settings.get(AccountsSettings.defaultReturnCostMillimes),
    ]);
    const branch = code ? await this.geo.getBranchByCode(code) : null;
    const usable = branch !== null && !branch.archived && canSeeBranch(actor.scope, branch.id);
    return { branchCode: usable ? branch.code : null, deliveryCostMillimes, returnCostMillimes };
  }

  async list(actor: Principal, query: AccountListQuery): Promise<AccountPageDto> {
    const rows = await this.repository.list({
      ...query,
      branchIds: actor.scope.global ? undefined : actor.scope.branchIds,
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map(toAccountSummaryDto),
      nextCursor: rows.length > query.limit ? page[page.length - 1]!.id : null,
    };
  }

  async get(actor: Principal, id: string): Promise<AccountDto> {
    return this.view.dto(await this.findInScope(actor, id));
  }

  /** Contenu d'une image de pièce légale (décision n° 88), pour qui voit le compte */
  async documentContent(
    actor: Principal,
    id: string,
    documentId: string,
  ): Promise<{ stream: Readable; mime: string; size: number }> {
    const account = await this.findInScope(actor, id);
    const document = account.documents.find((d) => d.id === documentId);
    if (!document) throw Errors.notFound();
    return this.files.open(document.fileId);
  }

  /** Hors périmètre = 404, comme s'il n'existait pas (DAT §10) */
  private async findInScope(actor: Principal, id: string): Promise<AccountRow> {
    const row = await this.repository.find(id);
    if (!row || !canSeeBranch(actor.scope, row.branchId)) throw Errors.notFound();
    return row;
  }
}
