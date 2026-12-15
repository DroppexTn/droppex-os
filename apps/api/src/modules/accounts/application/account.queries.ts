import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { FilesService } from '../../../core/files/files.service.js';
import { canSeeBranch } from '../../../core/scope/scope.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import { IdentityFacade } from '../../identity/public/identity.facade.js';
import type {
  AccountDefaultsDto,
  AccountDto,
  AccountListQuery,
  AccountPageDto,
  SalesRepDto,
} from '../api/accounts.schemas.js';
import { seesAllAccounts } from '../domain/account-rules.js';
import {
  AccountsRepository,
  toAccountSummaryDto,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';
import { canSeeAccount, portfolioSalesRep } from './account-access.js';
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
    @Inject(IdentityFacade) private readonly identity: IdentityFacade,
  ) {}

  /**
   * Valeurs proposées par l'écran de création (décision n° 92) : agence par défaut seulement si
   * elle existe, est active et entre dans le périmètre ; coûts de livraison et de retour,
   * suppléments de taille Moyen et Grand (décision n° 99).
   */
  async defaults(actor: Principal): Promise<AccountDefaultsDto> {
    const [
      code,
      deliveryCostMillimes,
      returnCostMillimes,
      mediumSupplementMillimes,
      largeSupplementMillimes,
    ] = await Promise.all([
      this.settings.get(AccountsSettings.defaultBranchCode),
      this.settings.get(AccountsSettings.defaultDeliveryCostMillimes),
      this.settings.get(AccountsSettings.defaultReturnCostMillimes),
      this.settings.get(AccountsSettings.defaultMediumSupplementMillimes),
      this.settings.get(AccountsSettings.defaultLargeSupplementMillimes),
    ]);
    const branch = code ? await this.geo.getBranchByCode(code) : null;
    const usable = branch !== null && !branch.archived && canSeeBranch(actor.scope, branch.id);
    return {
      branchCode: usable ? branch.code : null,
      deliveryCostMillimes,
      returnCostMillimes,
      mediumSupplementMillimes,
      largeSupplementMillimes,
    };
  }

  async list(actor: Principal, query: AccountListQuery): Promise<AccountPageDto> {
    // Décision n° 93 : hors Validation, ses comptes seulement ; un autre commercial demandé = rien
    const own = portfolioSalesRep(actor);
    const requested = query.salesRepId === 'none' ? null : query.salesRepId;
    const { page, pageSize } = query;
    if (own && requested !== undefined && requested !== own) {
      return { items: [], page, pageSize, total: 0 };
    }
    // Recherche aussi par nom du commercial responsable ; le portefeuille reste dans le filtre
    const salesRepIdsMatchingQ = query.q ? await this.identity.findStaffIdsByName(query.q) : [];
    const filter = {
      q: query.q,
      branchId: query.branchId,
      offer: query.offer,
      status: query.status,
      salesRepIdsMatchingQ,
      salesRepId: own ?? requested,
      branchIds: actor.scope.global ? undefined : actor.scope.branchIds,
    };
    // Page numérotée et total (décision n° 96) ; au-delà de la dernière page : `items` vide
    const [rows, total] = await Promise.all([
      this.repository.list(filter, { page, pageSize }),
      this.repository.count(filter),
    ]);
    const names = await this.identity.getDisplayNames(
      rows.flatMap((row) => (row.salesRepId ? [row.salesRepId] : [])),
    );
    return {
      items: rows.map((row) => toAccountSummaryDto(row, names)),
      page,
      pageSize,
      total,
    };
  }

  /**
   * Commerciaux responsables possibles (décision n° 93) : avec `accounts` Validation, ceux qui
   * couvrent au moins une agence du périmètre ; en dessous, soi-même seulement.
   */
  async salesReps(actor: Principal): Promise<SalesRepDto[]> {
    const managers = await this.identity.listAccountManagers();
    const all = seesAllAccounts(actor.permissions.accounts);
    return managers
      .filter((manager) =>
        all
          ? actor.scope.global ||
            manager.global ||
            manager.branchIds.some((id) => canSeeBranch(actor.scope, id))
          : manager.id === actor.userId,
      )
      .map(({ id, displayName, global, branchIds }) => ({
        id,
        name: displayName,
        global,
        branchIds: [...branchIds],
      }));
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

  /** Hors périmètre ou hors portefeuille = 404, comme s'il n'existait pas (DAT §10, n° 93) */
  private async findInScope(actor: Principal, id: string): Promise<AccountRow> {
    const row = await this.repository.find(id);
    if (!row || !canSeeAccount(actor, row)) throw Errors.notFound();
    return row;
  }
}
