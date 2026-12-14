import { Inject, Injectable } from '@nestjs/common';
import { FilesService } from '../../../core/files/files.service.js';
import type { AccountDto } from '../api/accounts.schemas.js';
import {
  documentFileIds,
  toAccountDto,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';

/** Fiche du compte avec les métadonnées de ses images (type, taille), lues dans `platform.files`. */
@Injectable()
export class AccountView {
  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  async dto(row: AccountRow): Promise<AccountDto> {
    return toAccountDto(row, await this.files.describe(documentFileIds(row)));
  }
}
