import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import type { Principal } from '../../../core/auth/principal.js';
import { businessDate, CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { DomainError, Errors } from '../../../core/errors/domain-error.js';
import { EventsService } from '../../../core/events/events.service.js';
import { IMAGE_MIMES, PDF_MIME } from '../../../core/files/file-content.js';
import { FilesService, type StoredFile } from '../../../core/files/files.service.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { assertBranchInScope } from '../../../core/scope/scope.js';
import { GeoFacade } from '../../geo/public/geo.facade.js';
import {
  IdentityFacade,
  type AccessChange,
  type CredentialsDelivery,
} from '../../identity/public/identity.facade.js';
import type { AccountOffer } from '../domain/account-rules.js';
import {
  ACCOUNT_EVENTS,
  type AccountChangedPayload,
  type AccountEventType,
} from '../public/events.js';
import type {
  AccountDto,
  AddAccountDocumentsBody,
  AccountWithCredentialsDto,
  CreateAccountBody,
  SetPickupAddressBody,
  UpdateAccountBody,
} from '../api/accounts.schemas.js';
import { AccountErrors } from '../domain/account-errors.js';
import {
  countDocuments,
  documentProblems,
  legalIdentityProblems,
  prepaidProblems,
  ribProblems,
  type BillingMode,
  type AccountStatus,
  type DocumentKind,
  type FiscalType,
  type PayoutMethod,
  salesRepCoversBranch,
  seesAllAccounts,
} from '../domain/account-rules.js';
import {
  AccountsRepository,
  toDbDate,
  type AccountRow,
} from '../infrastructure/accounts.repository.js';
import { canSeeAccount } from './account-access.js';
import { AccountView } from './account-view.js';
import { AccountsSettings } from './accounts.settings.js';

const NO_CHANGE: AccessChange = { userIds: [], revokedFamilies: [] };

/** Types acceptés pour les images des pièces légales (décision n° 88) */
const DOCUMENT_MIMES = [...IMAGE_MIMES, PDF_MIME] as const;

/** Champs du compte dont l'audit garde la valeur ; les autres (identité, contact, pièces) : le nom seul */
const AUDITED_VALUES = new Set([
  'branchId',
  'governorateId',
  'delegationId',
  'fiscalType',
  'clientType',
  'billingMode',
  'prepaidBalance',
  'deliveryCostMillimes',
  'returnCostMillimes',
  'mediumSupplementMillimes',
  'largeSupplementMillimes',
  'payoutMethod',
  // Identifiant du commercial responsable (décision n° 93), jamais son nom ni son contact
  'salesRepId',
]);

/** Montants du compte en millimes, colonnes `BIGINT` (règle d'or n° 2 ; décisions n° 81 et 99) */
const MILLIMES_FIELDS = new Set([
  'deliveryCostMillimes',
  'returnCostMillimes',
  'mediumSupplementMillimes',
  'largeSupplementMillimes',
]);

/**
 * Comptes clients (DS-07 §6.1, décisions n° 70 à 87) : création avec l'adresse de ramassage et le
 * propriétaire, modification, accès, statut, suppression douce. Une action = une transaction (règle
 * d'or n° 3) ; droits relus et sessions coupées après le commit.
 */
@Injectable()
export class AccountCommands {
  constructor(
    @Inject(AccountsRepository) private readonly repository: AccountsRepository,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(IdentityFacade) private readonly identity: IdentityFacade,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AccountView) private readonly view: AccountView,
    @Inject(EventsService) private readonly events: EventsService,
  ) {}

  /**
   * Envoi d'une image ou d'un PDF de pièce légale (décisions n° 88 et 89) : vrai type vérifié, image
   * réencodée sans métadonnées, fichier libre jusqu'à ce qu'un compte le cite.
   */
  async uploadDocumentFile(actor: Principal, buffer: Buffer): Promise<StoredFile> {
    return this.files.store({
      buffer,
      purpose: 'ACCOUNT_DOCUMENT',
      createdBy: actor.userId,
      allowed: DOCUMENT_MIMES,
      maxBytes: await this.settings.get(AccountsSettings.documentMaxBytes),
    });
  }

  async create(actor: Principal, body: CreateAccountBody): Promise<AccountWithCredentialsDto> {
    const { account, password, change } = await this.createInTransaction(actor, body);
    await this.identity.applyAccessChange(change);
    return { account, password };
  }

  @Transactional()
  private async createInTransaction(actor: Principal, body: CreateAccountBody) {
    assertBranchInScope(actor.scope, body.branchId);
    await this.assertBranchActive(body.branchId);
    await this.assertDelegation(body.delegationId, body.governorateId);
    await this.assertPickupDelegation(body.pickupAddress.delegationId);
    this.assertLegalIdentity({
      fiscalType: body.fiscalType,
      cin: body.cin ?? null,
      birthDate: body.birthDate ?? null,
      rne: body.rne ?? null,
    });
    // Décision n° 91 : RIB en virement seulement
    const rib = body.payoutMethod === 'BANK_TRANSFER' ? (body.rib ?? null) : null;
    this.assertRib(body.payoutMethod, rib);
    // DS-07 §3.1, décision n° 97 : nombre de livraisons en Pack Prépayé seulement
    const prepaidBalance = body.billingMode === 'PREPAID' ? (body.prepaidBalance ?? null) : null;
    this.assertPrepaid(body.billingMode, prepaidBalance);
    await this.assertDocuments(body.fiscalType, body.payoutMethod, countDocuments(body.documents));
    const salesRepId = await this.salesRepForCreation(actor, body.salesRepId, body.branchId);
    const created = await this.repository.create(
      {
        offer: body.offer,
        status: 'ACTIVE',
        branchId: body.branchId,
        salesRepId,
        governorateId: body.governorateId,
        delegationId: body.delegationId,
        ownerName: body.ownerName,
        businessName: body.businessName,
        legalName: body.legalName ?? null,
        address: body.address,
        postalCode: body.postalCode ?? null,
        phone1: body.phone1,
        phone2: body.phone2 ?? null,
        email: body.email ?? null,
        fiscalType: body.fiscalType,
        patente: body.patente ?? null,
        rne: body.rne ?? null,
        cin: body.cin ?? null,
        birthDate: toDbDate(body.birthDate ?? null),
        clientType: body.clientType,
        productNature: body.productNature ?? null,
        billingMode: body.billingMode,
        prepaidBalance,
        deliveryCostMillimes: BigInt(body.deliveryCostMillimes),
        returnCostMillimes: BigInt(body.returnCostMillimes),
        mediumSupplementMillimes: BigInt(body.mediumSupplementMillimes),
        largeSupplementMillimes: BigInt(body.largeSupplementMillimes),
        payoutMethod: body.payoutMethod,
        rib,
        socialLinks: body.socialLinks,
        note: body.note ?? null,
        createdBy: actor.userId,
      },
      {
        label: body.pickupAddress.label ?? null,
        address: body.pickupAddress.address,
        delegationId: body.pickupAddress.delegationId,
        createdBy: actor.userId,
      },
    );
    await this.attachDocuments(actor, created.id, body.documents);
    const row = (await this.repository.find(created.id))!;
    // Ni CIN, ni RIB, ni téléphone, ni e-mail dans l'audit (DAT §11, décision n° 80)
    await this.audit.record({
      action: 'accounts.account.created',
      targetType: 'account',
      targetId: row.id,
      after: {
        offer: row.offer,
        branchId: row.branchId,
        salesRepId: row.salesRepId,
        fiscalType: row.fiscalType,
        clientType: row.clientType,
        billingMode: row.billingMode,
        prepaidBalance: row.prepaidBalance,
        payoutMethod: row.payoutMethod,
        credentialsDelivery: body.credentialsDelivery,
        documents: countDocuments(body.documents),
      },
    });
    await this.publish(ACCOUNT_EVENTS.created, row, row.version);
    // En dernier : l'e-mail des accès part à la fin, un échec annule tout (décisions n° 61 et 70)
    const credentials = await this.withAccountFields(() =>
      this.identity.createAccountOwner({
        accountId: row.id,
        offer: row.offer,
        displayName: row.ownerName,
        email: row.email,
        phone: row.phone1,
        locale: body.locale,
        delivery: body.credentialsDelivery,
        createdBy: actor.userId,
      }),
    );
    return {
      account: await this.view.dto(row),
      password: credentials.password,
      change: credentials.change,
    };
  }

  @Transactional()
  async update(actor: Principal, id: string, body: UpdateAccountBody): Promise<AccountDto> {
    const current = await this.findInScope(actor, id);
    const { version, ...input } = body;
    // Décision n° 91 : en espèces, le RIB est vidé
    const payoutMethod = input.payoutMethod ?? current.payoutMethod;
    // Décision n° 97 : le nombre de livraisons du pack est vidé hors Pack Prépayé
    const billingMode = input.billingMode ?? current.billingMode;
    const fields = {
      ...input,
      ...(payoutMethod === 'CASH' && { rib: null }),
      ...(billingMode !== 'PREPAID' && { prepaidBalance: null }),
    };
    const changed = (Object.keys(fields) as (keyof typeof fields)[]).filter(
      (key) => fields[key] !== undefined && !sameValue(key, fields[key], current),
    );
    if (changed.length === 0) {
      if (current.version !== version) throw Errors.versionConflict();
      return this.view.dto(current);
    }
    const merged = {
      branchId: fields.branchId ?? current.branchId,
      governorateId: fields.governorateId ?? current.governorateId,
      delegationId: fields.delegationId ?? current.delegationId,
      fiscalType: fields.fiscalType ?? current.fiscalType,
      cin: fields.cin !== undefined ? fields.cin : current.cin,
      birthDate:
        fields.birthDate !== undefined ? fields.birthDate : isoDate(current.birthDate ?? null),
      rne: fields.rne !== undefined ? fields.rne : current.rne,
    };
    if (changed.includes('branchId')) {
      assertBranchInScope(actor.scope, merged.branchId);
      await this.assertBranchActive(merged.branchId);
    }
    // Décision n° 93 : changer le responsable demande Validation ; il doit couvrir l'agence du compte
    if (changed.includes('salesRepId') && !seesAllAccounts(actor.permissions.accounts)) {
      throw AccountErrors.salesRepForbidden();
    }
    const salesRepId = fields.salesRepId ?? current.salesRepId;
    if ((changed.includes('salesRepId') || changed.includes('branchId')) && salesRepId) {
      await this.assertSalesRepEligible(salesRepId, merged.branchId);
    }
    if (changed.includes('governorateId') || changed.includes('delegationId')) {
      await this.assertDelegation(merged.delegationId, merged.governorateId);
    }
    this.assertLegalIdentity(merged);
    if (changed.includes('payoutMethod') || changed.includes('rib')) {
      this.assertRib(payoutMethod, fields.rib !== undefined ? fields.rib : current.rib);
    }
    if (changed.includes('billingMode') || changed.includes('prepaidBalance')) {
      this.assertPrepaid(
        billingMode,
        fields.prepaidBalance !== undefined ? fields.prepaidBalance : current.prepaidBalance,
      );
    }
    if (changed.includes('fiscalType') || changed.includes('payoutMethod')) {
      await this.assertDocuments(
        merged.fiscalType,
        payoutMethod,
        countDocuments(current.documents),
      );
    }
    if (changed.includes('email') || changed.includes('phone1')) {
      // E-mail et téléphone 1 sont les identifiants de connexion du propriétaire (décision n° 70)
      await this.withAccountFields(() =>
        this.identity.updateAccountOwnerIdentifiers(id, {
          ...(changed.includes('email') && { email: fields.email }),
          ...(changed.includes('phone1') && { phone: fields.phone1 }),
        }),
      );
    }
    const data: Record<string, unknown> = {};
    for (const key of changed) {
      const value = fields[key];
      data[key] =
        key === 'birthDate'
          ? toDbDate((value as string | null) ?? null)
          : MILLIMES_FIELDS.has(key)
            ? BigInt(value as number)
            : value;
    }
    await this.repository.update(id, version, data);
    await this.audit.record({
      action: 'accounts.account.updated',
      targetType: 'account',
      targetId: id,
      before: auditedValues(changed, current),
      after: { changed, ...auditedValues(changed, data) },
    });
    const updated = (await this.repository.find(id))!;
    await this.publish(ACCOUNT_EVENTS.updated, updated, updated.version, current);
    return this.view.dto(updated);
  }

  /** Remplace l'adresse de ramassage (décision n° 87 ; une seule en Lite, DS-03 §1.1) */
  @Transactional()
  async setPickupAddress(
    actor: Principal,
    id: string,
    body: SetPickupAddressBody,
  ): Promise<AccountDto> {
    await this.findInScope(actor, id);
    await this.assertPickupDelegation(body.delegationId);
    // La version du compte couvre ses adresses : modifié entre-temps = 409
    await this.repository.update(id, body.version, {});
    await this.repository.replacePickupAddresses(
      id,
      {
        label: body.label ?? null,
        address: body.address,
        delegationId: body.delegationId,
        createdBy: actor.userId,
      },
      this.clock.now(),
    );
    await this.audit.record({
      action: 'accounts.pickup_address.replaced',
      targetType: 'account',
      targetId: id,
      after: { delegationId: body.delegationId },
    });
    const updated = (await this.repository.find(id))!;
    await this.publish(ACCOUNT_EVENTS.pickupAddressReplaced, updated, updated.version);
    return this.view.dto(updated);
  }

  /** Nouveaux accès du propriétaire : e-mail ou copie (décision n° 70) */
  async issueCredentials(
    actor: Principal,
    id: string,
    delivery: CredentialsDelivery,
  ): Promise<{ password: string | null }> {
    const { password, change } = await this.issueInTransaction(actor, id, delivery);
    await this.identity.applyAccessChange(change);
    return { password };
  }

  @Transactional()
  private async issueInTransaction(actor: Principal, id: string, delivery: CredentialsDelivery) {
    await this.findInScope(actor, id);
    return this.identity.issueAccountOwnerCredentials(id, delivery);
  }

  /** Statut du compte et de ses utilisateurs (décision n° 79) : désactivé = sessions coupées */
  async setStatus(
    actor: Principal,
    id: string,
    version: number,
    status: AccountStatus,
  ): Promise<AccountDto> {
    const { account, change } = await this.setStatusInTransaction(actor, id, version, status);
    await this.identity.applyAccessChange(change);
    return account;
  }

  @Transactional()
  private async setStatusInTransaction(
    actor: Principal,
    id: string,
    version: number,
    status: AccountStatus,
  ): Promise<{ account: AccountDto; change: AccessChange }> {
    const current = await this.findInScope(actor, id);
    if (current.status === status) {
      if (current.version !== version) throw Errors.versionConflict();
      return { account: await this.view.dto(current), change: NO_CHANGE };
    }
    await this.repository.update(id, version, { status });
    const change = await this.identity.setAccountUsersStatus(id, status);
    await this.audit.record({
      action: status === 'DISABLED' ? 'accounts.account.disabled' : 'accounts.account.enabled',
      targetType: 'account',
      targetId: id,
      before: { status: current.status },
      after: { status },
    });
    const updated = (await this.repository.find(id))!;
    await this.publish(
      status === 'DISABLED' ? ACCOUNT_EVENTS.disabled : ACCOUNT_EVENTS.enabled,
      updated,
      updated.version,
    );
    return { account: await this.view.dto(updated), change };
  }

  /**
   * Changement d'offre (décision n° 94) : Lite ↔ Pro, propriétaire passé au rôle de gérant de la
   * nouvelle offre et sessions coupées, dans la même transaction. Ni essai ni facturation (AV-34).
   */
  async changeOffer(
    actor: Principal,
    id: string,
    version: number,
    offer: AccountOffer,
  ): Promise<AccountDto> {
    const { account, change } = await this.changeOfferInTransaction(actor, id, version, offer);
    await this.identity.applyAccessChange(change);
    return account;
  }

  @Transactional()
  private async changeOfferInTransaction(
    actor: Principal,
    id: string,
    version: number,
    offer: AccountOffer,
  ): Promise<{ account: AccountDto; change: AccessChange }> {
    const current = await this.findInScope(actor, id);
    if (current.offer === offer) {
      if (current.version !== version) throw Errors.versionConflict();
      return { account: await this.view.dto(current), change: NO_CHANGE };
    }
    await this.repository.update(id, version, { offer });
    const change = await this.identity.changeAccountOwnerOffer(id, offer);
    await this.audit.record({
      action: 'accounts.account.offer_changed',
      targetType: 'account',
      targetId: id,
      before: { offer: current.offer },
      after: { offer },
    });
    const updated = (await this.repository.find(id))!;
    await this.publish(ACCOUNT_EVENTS.offerChanged, updated, updated.version);
    return { account: await this.view.dto(updated), change };
  }

  /**
   * Suppression douce (décision n° 67) : compte et adresses marqués supprimés, utilisateurs du compte
   * supprimés (e-mail et téléphone libérés, sessions coupées).
   */
  async delete(actor: Principal, id: string, version: number): Promise<void> {
    const change = await this.deleteInTransaction(actor, id, version);
    await this.identity.applyAccessChange(change);
  }

  @Transactional()
  private async deleteInTransaction(
    actor: Principal,
    id: string,
    version: number,
  ): Promise<AccessChange> {
    const current = await this.findInScope(actor, id);
    await this.repository.softDelete(id, version, this.clock.now());
    const change = await this.identity.deleteAccountUsers(id);
    await this.audit.record({
      action: 'accounts.account.deleted',
      targetType: 'account',
      targetId: id,
      before: { status: current.status, offer: current.offer, branchId: current.branchId },
    });
    // Le compte n'existe plus pour les lectures : pas de version
    await this.publish(ACCOUNT_EVENTS.deleted, current, null);
    return change;
  }

  /** Ajoute des images de pièces légales déjà envoyées (décision n° 88) */
  @Transactional()
  async addDocuments(
    actor: Principal,
    id: string,
    body: AddAccountDocumentsBody,
  ): Promise<AccountDto> {
    const current = await this.findInScope(actor, id);
    const counts = countDocuments([...current.documents, ...body.documents]);
    await this.assertDocuments(current.fiscalType, current.payoutMethod, counts);
    await this.repository.update(id, body.version, {});
    await this.attachDocuments(actor, id, body.documents);
    await this.audit.record({
      action: 'accounts.document.added',
      targetType: 'account',
      targetId: id,
      after: { documents: body.documents.map((d) => ({ kind: d.kind, fileId: d.fileId })) },
    });
    const updated = (await this.repository.find(id))!;
    await this.publish(ACCOUNT_EVENTS.documentAdded, updated, updated.version);
    return this.view.dto(updated);
  }

  /** Retire une image ; jamais la dernière exigée par le type fiscal (décision n° 88) */
  @Transactional()
  async removeDocument(
    actor: Principal,
    id: string,
    documentId: string,
    version: number,
  ): Promise<void> {
    const current = await this.findInScope(actor, id);
    const document = current.documents.find((d) => d.id === documentId);
    if (!document) throw Errors.notFound();
    const remaining = countDocuments(current.documents.filter((d) => d.id !== documentId));
    await this.assertDocuments(current.fiscalType, current.payoutMethod, remaining);
    await this.repository.update(id, version, {});
    await this.repository.softDeleteDocument(documentId, this.clock.now());
    await this.files.softDelete(document.fileId);
    await this.audit.record({
      action: 'accounts.document.removed',
      targetType: 'account',
      targetId: id,
      before: { documentId, kind: document.kind, fileId: document.fileId },
    });
    // `update` a monté la version d'une unité
    await this.publish(ACCOUNT_EVENTS.documentRemoved, current, version + 1);
  }

  /**
   * Événement du compte (DAT §9, règle d'or n° 4), dans la transaction de l'action. `before` :
   * l'état d'avant, pour prévenir aussi l'ancienne agence ou l'ancien commercial s'ils ont changé.
   */
  private async publish(
    type: AccountEventType,
    row: { id: string; branchId: string; salesRepId: string | null },
    version: number | null,
    before?: { branchId: string; salesRepId: string | null },
  ): Promise<void> {
    const moved =
      before && (before.branchId !== row.branchId || before.salesRepId !== row.salesRepId);
    const payload: AccountChangedPayload = {
      accountId: row.id,
      branchId: row.branchId,
      salesRepId: row.salesRepId,
      ...(moved && { previous: { branchId: before.branchId, salesRepId: before.salesRepId } }),
    };
    await this.events.publish({
      type,
      aggregate: { type: 'account', id: row.id, version },
      scope: { branchId: row.branchId, accountId: row.id },
      payload,
    });
  }

  /** Pièces des catégories exigées et limite par catégorie (décisions n° 88 et 91) */
  private async assertDocuments(
    fiscalType: FiscalType,
    payoutMethod: PayoutMethod,
    counts: Record<DocumentKind, number>,
  ): Promise<void> {
    const max = await this.settings.get(AccountsSettings.documentsPerKindMax);
    const problems = documentProblems(fiscalType, payoutMethod, counts, max);
    if (problems.length > 0) throw AccountErrors.documents(problems);
  }

  /** Rattache au compte des fichiers envoyés par le même auteur et encore libres */
  private async attachDocuments(
    actor: Principal,
    accountId: string,
    documents: readonly { kind: DocumentKind; fileId: string }[],
  ): Promise<void> {
    await this.files.claim(
      documents.map((d) => d.fileId),
      documents.map((_, i) => `documents.${i}.fileId`),
      {
        purpose: 'ACCOUNT_DOCUMENT',
        createdBy: actor.userId,
        linkedType: 'account',
        linkedId: accountId,
      },
    );
    await this.repository.addDocuments(accountId, documents, actor.userId);
  }

  /** Compte non supprimé du périmètre et du portefeuille ; sinon 404 (DAT §10, décision n° 93) */
  private async findInScope(actor: Principal, id: string): Promise<AccountRow> {
    const row = await this.repository.find(id);
    if (!row || !canSeeAccount(actor, row)) throw Errors.notFound();
    return row;
  }

  /**
   * Responsable d'un nouveau compte (décision n° 93) : un commercial (droit inférieur à Validation)
   * l'est d'office et ne peut pas en désigner un autre ; avec Validation, le choix est obligatoire.
   */
  private async salesRepForCreation(
    actor: Principal,
    requested: string | undefined,
    branchId: string,
  ): Promise<string> {
    if (!seesAllAccounts(actor.permissions.accounts)) {
      if (requested !== undefined && requested !== actor.userId) {
        throw AccountErrors.salesRepForbidden();
      }
      return actor.userId;
    }
    if (!requested) throw AccountErrors.salesRepRequired();
    await this.assertSalesRepEligible(requested, branchId);
    return requested;
  }

  /** Personnel actif à `accounts` Édition ou plus, dont le périmètre couvre l'agence (n° 93) */
  private async assertSalesRepEligible(salesRepId: string, branchId: string): Promise<void> {
    const managers = await this.identity.listAccountManagers();
    const rep = managers.find((manager) => manager.id === salesRepId);
    if (!rep || !salesRepCoversBranch(rep, branchId)) throw AccountErrors.salesRepNotEligible();
  }

  /** Agence active, sous verrou partagé contre sa suppression (décision n° 68) */
  private async assertBranchActive(branchId: string): Promise<void> {
    if (!(await this.geo.activeBranchesExist([branchId]))) throw AccountErrors.branchNotFound();
  }

  /** Délégation de la liste officielle et du gouvernorat choisi */
  private async assertDelegation(delegationId: string, governorateId: string): Promise<void> {
    const routing = await this.geo.resolveDelegation(delegationId);
    if (!routing || routing.archived) throw AccountErrors.delegationNotFound('delegationId');
    if (routing.governorateId !== governorateId) throw AccountErrors.delegationMismatch();
  }

  private async assertPickupDelegation(delegationId: string): Promise<void> {
    const routing = await this.geo.resolveDelegation(delegationId);
    if (!routing || routing.archived) {
      throw AccountErrors.delegationNotFound('pickupAddress.delegationId');
    }
  }

  /** Nombre de livraisons obligatoire en Pack Prépayé (DS-07 §3.1, décision n° 97) */
  private assertPrepaid(billingMode: BillingMode, prepaidBalance: number | null): void {
    const [problem] = prepaidProblems(billingMode, prepaidBalance);
    if (problem) throw AccountErrors.prepaid(problem);
  }

  /** RIB obligatoire en virement, clé vérifiée (décision n° 91) */
  private assertRib(payoutMethod: PayoutMethod, rib: string | null): void {
    const [problem] = ribProblems(payoutMethod, rib);
    if (problem) throw AccountErrors.rib(problem);
  }

  /** Pièces légales (décisions n° 73 et 74), âge à la date du jour à Tunis */
  private assertLegalIdentity(identity: Parameters<typeof legalIdentityProblems>[0]): void {
    const problems = legalIdentityProblems(identity, businessDate(this.clock.now()));
    if (problems.length > 0) throw AccountErrors.legalIdentity(problems);
  }

  /** Les identifiants pris sont signalés sur les champs du compte (`phone1`, pas `phone`) */
  private withAccountFields<T>(action: () => Promise<T>): Promise<T> {
    return action().catch((error: unknown) => {
      throw error instanceof DomainError && error.code === 'USER_IDENTIFIER_TAKEN'
        ? AccountErrors.renamePhoneField(error)
        : error;
    });
  }
}

function isoDate(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

/** Valeur envoyée identique à celle enregistrée (rien à changer ni à auditer) */
function sameValue(key: string, value: unknown, row: AccountRow): boolean {
  const stored = (row as unknown as Record<string, unknown>)[key];
  if (key === 'birthDate') return value === isoDate(row.birthDate);
  if (typeof stored === 'bigint') return BigInt(value as number) === stored;
  if (key === 'socialLinks') return JSON.stringify(value) === JSON.stringify(stored);
  return value === stored;
}

function auditedValues(
  changed: readonly string[],
  source: object,
): Record<string, string | number | null> {
  const values: Record<string, string | number | null> = {};
  for (const key of changed) {
    if (!AUDITED_VALUES.has(key)) continue;
    const value = (source as Record<string, unknown>)[key];
    values[key] = typeof value === 'bigint' ? Number(value) : (value as string | number | null);
  }
  return values;
}
