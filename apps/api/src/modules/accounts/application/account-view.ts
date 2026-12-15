import { Inject, Injectable } from '@nestjs/common';
import { FilesService } from '../../../core/files/files.service.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import { IdentityFacade } from '../../identity/public/identity.facade.js';
import type { AccountDto } from '../api/accounts.schemas.js';
import {
  documentFileIds,
  toAccountDto,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';

/**
 * Fiche du compte avec les métadonnées de ses images (type, taille), lues dans `platform.files`, le
 * gouvernorat de chaque délégation de ramassage, lu par la façade `geo`, et le nom du commercial
 * responsable, lu par la façade `identity` (décision n° 93).
 */
@Injectable()
export class AccountView {
  constructor(
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(IdentityFacade) private readonly identity: IdentityFacade,
  ) {}

  async dto(row: AccountRow): Promise<AccountDto> {
    const delegationIds = [...new Set(row.pickupAddresses.map((a) => a.delegationId))];
    const routings = await Promise.all(delegationIds.map((id) => this.geo.resolveDelegation(id)));
    const governorates = new Map(
      routings.flatMap((routing) =>
        routing ? [[routing.delegationId, routing.governorateId] as const] : [],
      ),
    );
    const [files, salesRepNames] = await Promise.all([
      this.files.describe(documentFileIds(row)),
      this.identity.getDisplayNames(row.salesRepId ? [row.salesRepId] : []),
    ]);
    return toAccountDto(row, files, governorates, salesRepNames);
  }
}
