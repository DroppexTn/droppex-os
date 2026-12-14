import { Inject, Injectable } from '@nestjs/common';
import { FilesService } from '../../../core/files/files.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import type { AccountDto } from '../api/accounts.schemas.js';
import {
  documentFileIds,
  toAccountDto,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';

/**
 * Fiche du compte avec les métadonnées de ses images (type, taille), lues dans `platform.files`, et
 * le gouvernorat de chaque délégation de ramassage, lu par la façade `geo`.
 */
@Injectable()
export class AccountView {
  constructor(
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
  ) {}

  async dto(row: AccountRow): Promise<AccountDto> {
    const delegationIds = [...new Set(row.pickupAddresses.map((a) => a.delegationId))];
    const routings = await Promise.all(delegationIds.map((id) => this.geo.resolveDelegation(id)));
    const governorates = new Map(
      routings.flatMap((routing) =>
        routing ? [[routing.delegationId, routing.governorateId] as const] : [],
      ),
    );
    return toAccountDto(row, await this.files.describe(documentFileIds(row)), governorates);
  }
}
