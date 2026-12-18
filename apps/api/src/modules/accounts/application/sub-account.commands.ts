import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import type { Principal } from '../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { EventsService } from '../../../core/events/events.service.js';
import { IMAGE_MIMES } from '../../../core/files/file-content.js';
import { FilesService, type StoredFile } from '../../../core/files/files.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import type {
  SubAccountBody,
  SubAccountDto,
  UpdateSubAccountBody,
} from '../api/sub-accounts.schemas.js';
import { AccountErrors } from '../domain/account-errors.js';
import {
  normalizeSubAccountName,
  sameSubAccountName,
  subAccountsWritable,
} from '../domain/sub-account-rules.js';
import type { AccountRow } from '../infrastructure/accounts.repository.js';
import {
  SubAccountsRepository,
  toSubAccountDto,
  type SubAccountRow,
} from '../infrastructure/sub-accounts.repository.js';
import {
  SUB_ACCOUNT_EVENTS,
  type SubAccountChangedPayload,
  type SubAccountEventType,
} from '../public/events.js';
import { AccountsSettings } from './accounts.settings.js';
import { SubAccountQueries } from './sub-account.queries.js';

/** Rattachement d'un logo dans `platform.files` */
const LOGO_LINK = 'sub_account';

/**
 * Sous-comptes (boutiques) d'un compte Pro Sender (DS-04 §10.1 ; décisions n° 104 et 105) : création,
 * modification du nom ou du logo, suppression douce. Même logique pour le personnel (depuis la fiche
 * du compte) et pour le gérant Pro (depuis le portail) : le compte est résolu par l'appelant. Une
 * action = une transaction (règle d'or n° 3), audit et événement dans la transaction (n° 4).
 */
@Injectable()
export class SubAccountCommands {
  constructor(
    @Inject(SubAccountsRepository) private readonly repository: SubAccountsRepository,
    @Inject(SubAccountQueries) private readonly queries: SubAccountQueries,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(EventsService) private readonly events: EventsService,
  ) {}

  /**
   * Envoi du logo d'une boutique (image JPEG, PNG ou WebP, réencodée sans métadonnées par
   * `core/files`, décision n° 89) ; le fichier reste libre jusqu'à ce qu'une boutique le cite.
   */
  async uploadLogo(actor: Principal, buffer: Buffer): Promise<StoredFile> {
    return this.files.store({
      buffer,
      purpose: 'SUB_ACCOUNT_LOGO',
      createdBy: actor.userId,
      allowed: IMAGE_MIMES,
      maxBytes: await this.settings.get(AccountsSettings.logoMaxBytes),
    });
  }

  @Transactional()
  async create(
    actor: Principal,
    account: AccountRow,
    body: SubAccountBody,
  ): Promise<SubAccountDto> {
    this.assertWritable(account);
    const businessName = normalizeSubAccountName(body.businessName);
    await this.assertNameFree(account.id, businessName);
    // Le logo est rattaché (verrou de `claim`) avant d'être posé sur la ligne : un fichier déjà
    // pris répond 422 FILE_NOT_FOUND et non une violation de l'index unique `logo_file_id`
    const created = await this.repository.create({
      accountId: account.id,
      businessName,
      logoFileId: null,
      createdBy: actor.userId,
    });
    const row = body.logoFileId
      ? await this.claimLogo(actor, created.id, body.logoFileId).then(() =>
          this.repository.setLogo(created.id, body.logoFileId!),
        )
      : created;
    await this.audit.record({
      action: SUB_ACCOUNT_EVENTS.created,
      targetType: 'sub_account',
      targetId: row.id,
      after: { accountId: account.id, businessName, logo: row.logoFileId !== null },
    });
    await this.publish(SUB_ACCOUNT_EVENTS.created, account, row, row.version);
    return this.dto(row);
  }

  @Transactional()
  async update(
    actor: Principal,
    account: AccountRow,
    id: string,
    body: UpdateSubAccountBody,
  ): Promise<SubAccountDto> {
    this.assertWritable(account);
    const current = await this.queries.findVisible(actor, account.id, id);
    const businessName =
      body.businessName !== undefined ? normalizeSubAccountName(body.businessName) : undefined;
    const nameChanged = businessName !== undefined && businessName !== current.businessName;
    const logoChanged = body.logoFileId !== undefined && body.logoFileId !== current.logoFileId;
    if (!nameChanged && !logoChanged) {
      if (current.version !== body.version) throw Errors.versionConflict();
      return this.dto(current);
    }
    if (nameChanged && !sameSubAccountName(businessName, current.businessName)) {
      await this.assertNameFree(account.id, businessName);
    }
    // Nouveau logo rattaché d'abord (même raison que dans `create`), ancien logo marqué supprimé
    if (logoChanged && body.logoFileId) await this.claimLogo(actor, id, body.logoFileId);
    await this.repository.update(id, body.version, {
      ...(nameChanged && { businessName }),
      ...(logoChanged && { logoFileId: body.logoFileId }),
    });
    if (logoChanged && current.logoFileId) await this.files.softDelete(current.logoFileId);
    await this.audit.record({
      action: SUB_ACCOUNT_EVENTS.updated,
      targetType: 'sub_account',
      targetId: id,
      before: {
        ...(nameChanged && { businessName: current.businessName }),
        ...(logoChanged && { logo: current.logoFileId !== null }),
      },
      after: {
        accountId: account.id,
        ...(nameChanged && { businessName }),
        ...(logoChanged && { logo: body.logoFileId !== null }),
      },
    });
    const updated = (await this.repository.find(account.id, id))!;
    await this.publish(SUB_ACCOUNT_EVENTS.updated, account, updated, updated.version);
    return this.dto(updated);
  }

  /** Suppression douce (décision n° 67) : boutique et logo marqués supprimés, nom libéré */
  @Transactional()
  async delete(actor: Principal, account: AccountRow, id: string, version: number): Promise<void> {
    this.assertWritable(account);
    const current = await this.queries.findVisible(actor, account.id, id);
    await this.repository.softDelete(id, version, this.clock.now());
    if (current.logoFileId) await this.files.softDelete(current.logoFileId);
    await this.audit.record({
      action: SUB_ACCOUNT_EVENTS.deleted,
      targetType: 'sub_account',
      targetId: id,
      before: { accountId: account.id, businessName: current.businessName },
    });
    // La boutique n'existe plus pour les lectures : pas de version
    await this.publish(SUB_ACCOUNT_EVENTS.deleted, account, current, null);
  }

  /** DS-03 §1.1, DAT §10 : écriture réservée à l'offre Pro ; en Lite, lecture seule (décision n° 105) */
  assertWritable(account: AccountRow): void {
    if (!subAccountsWritable(account.offer)) throw AccountErrors.subAccountsRequirePro();
  }

  /** Décision n° 104 : un seul nom par compte, sans tenir compte de la casse */
  private async assertNameFree(accountId: string, businessName: string): Promise<void> {
    if (await this.repository.findByName(accountId, businessName)) {
      throw AccountErrors.subAccountNameTaken();
    }
  }

  /** Rattache un logo envoyé par le même auteur et encore libre, sinon `422 FILE_NOT_FOUND` */
  private claimLogo(actor: Principal, subAccountId: string, fileId: string): Promise<void> {
    return this.files.claim([fileId], ['logoFileId'], {
      purpose: 'SUB_ACCOUNT_LOGO',
      createdBy: actor.userId,
      linkedType: LOGO_LINK,
      linkedId: subAccountId,
    });
  }

  /** Événement de la boutique (DAT §9, règle d'or n° 4), dans la transaction de l'action */
  private async publish(
    type: SubAccountEventType,
    account: AccountRow,
    row: SubAccountRow,
    version: number | null,
  ): Promise<void> {
    const payload: SubAccountChangedPayload = {
      subAccountId: row.id,
      accountId: account.id,
      branchId: account.branchId,
      salesRepId: account.salesRepId,
    };
    await this.events.publish({
      type,
      aggregate: { type: 'sub_account', id: row.id, version },
      scope: { branchId: account.branchId, accountId: account.id },
      payload,
    });
  }

  private async dto(row: SubAccountRow): Promise<SubAccountDto> {
    const files = await this.files.describe(row.logoFileId ? [row.logoFileId] : []);
    return toSubAccountDto(row, files);
  }
}
