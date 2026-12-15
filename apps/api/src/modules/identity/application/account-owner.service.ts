import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { isUniqueViolation } from '../../../core/database/prisma-errors.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { Locale } from '../../../generated/prisma/client.js';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from '../domain/generate-password.js';
import {
  AccountUsersRepository,
  type AccountUserRow,
} from '../infrastructure/account-users.repository.js';
import { AccessAdminRepository } from '../infrastructure/access-admin.repository.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';
import { PasswordHasher } from '../infrastructure/password-hasher.js';
import { AccessAdminSupport } from './admin/access-admin.support.js';
import { AccessErrors, type IdentifierField } from './admin/access-errors.js';
import { CredentialsMailer } from './admin/credentials-mailer.js';

/** Offre du compte client (DS-03 §1.1) : rôle livré du propriétaire */
export type AccountOffer = 'LITE' | 'PRO';
/** Remise des accès (décisions n° 61 et 70) */
export type CredentialsDelivery = 'EMAIL' | 'COPY';

const OWNER_ROLE: Record<AccountOffer, string> = { LITE: 'MARCHAND_LITE', PRO: 'PRO_GERANT' };
const OWNER_ROLE_CODES = Object.values(OWNER_ROLE);

/**
 * Changement des accès à appliquer **après** le commit : droits relus (cache invalidé) et familles de
 * jetons révoquées (DAT §10). Opaque pour les autres modules.
 */
export interface AccessChange {
  readonly userIds: readonly string[];
  readonly revokedFamilies: readonly string[];
}

export interface AccountOwnerInput {
  accountId: string;
  offer: AccountOffer;
  displayName: string;
  /** Normalisés par l'appelant (`normalizeEmail`, `normalizePhone`) ; e-mail facultatif (n° 98) */
  email: string | null;
  phone: string;
  locale: Locale;
  delivery: CredentialsDelivery;
  createdBy: string;
}

export interface IssuedAccountCredentials {
  userId: string;
  /** Mot de passe provisoire, renvoyé une seule fois en `COPY` ; null en `EMAIL` */
  password: string | null;
  change: AccessChange;
}

/**
 * Propriétaire d'un compte client (décisions n° 70 et 71) : utilisateur `MERCHANT`, rôle
 * `MARCHAND_LITE` ou `PRO_GERANT`, périmètre `ACCOUNT`. Chaque méthode rejoint la transaction de
 * l'appelant (module `accounts`) ; l'e-mail des accès part en dernier, un échec annule tout.
 */
@Injectable()
export class AccountOwnerService {
  constructor(
    @Inject(AccountUsersRepository) private readonly repository: AccountUsersRepository,
    @Inject(AccessAdminRepository) private readonly admin: AccessAdminRepository,
    @Inject(IdentityRepository) private readonly identity: IdentityRepository,
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(CredentialsMailer) private readonly mailer: CredentialsMailer,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Transactional()
  async createOwner(input: AccountOwnerInput): Promise<IssuedAccountCredentials> {
    // Décision n° 98 : sans e-mail, les accès ne se remettent que par copie
    if (input.delivery === 'EMAIL' && !input.email) throw AccessErrors.credentialsEmailMissing();
    const role = await this.repository.findSystemRoleId(OWNER_ROLE[input.offer]);
    if (!role) throw new Error(`Rôle livré absent : ${OWNER_ROLE[input.offer]} (pnpm db:seed)`);
    const taken = await this.admin.takenIdentifiers({ email: input.email, phone: input.phone });
    if (taken.length > 0) throw AccessErrors.identifierTaken(taken);
    const password = await this.provisionalPassword();
    const user = await this.repository
      .createOwner({
        accountId: input.accountId,
        roleId: role.id,
        email: input.email,
        phone: input.phone,
        displayName: input.displayName,
        passwordHash: await this.hasher.hash(password),
        locale: input.locale,
        createdBy: input.createdBy,
      })
      .catch((error: unknown) => {
        // Course sur l'index unique : on signale les deux identifiants envoyés
        throw isUniqueViolation(error)
          ? AccessErrors.identifierTaken(['email', 'phone'] satisfies IdentifierField[])
          : error;
      });
    // Ni adresse, ni téléphone, ni mot de passe dans l'audit (DAT §11)
    await this.audit.record({
      action: 'identity.user.created',
      targetType: 'user',
      targetId: user.id,
      after: {
        audience: 'MERCHANT',
        roles: [{ id: role.id, code: OWNER_ROLE[input.offer] }],
        scopes: [{ scopeType: 'ACCOUNT', scopeId: input.accountId }],
        mfaEnabled: false,
        hasEmail: input.email !== null,
        hasPhone: true,
        credentialsDelivery: input.delivery,
      },
    });
    await this.deliver(user, input.delivery, password);
    return {
      userId: user.id,
      password: input.delivery === 'COPY' ? password : null,
      change: { userIds: [user.id], revokedFamilies: [] },
    };
  }

  /** Nouveaux accès du propriétaire (décisions n° 61 et 70) : mot de passe provisoire, sessions coupées */
  @Transactional()
  async issueCredentials(
    accountId: string,
    delivery: CredentialsDelivery,
  ): Promise<IssuedAccountCredentials> {
    const owner = await this.repository.findOwner(accountId, OWNER_ROLE_CODES);
    if (!owner) throw Errors.notFound();
    if (delivery === 'EMAIL' && !owner.email) throw AccessErrors.credentialsEmailMissing();
    const password = await this.provisionalPassword();
    await this.repository.update(owner.id, owner.version, {
      passwordHash: await this.hasher.hash(password),
      passwordChangedAt: this.clock.now(),
    });
    const revokedFamilies = await this.revokeSessions(owner.id);
    await this.audit.record({
      action: 'identity.user.credentials_issued',
      targetType: 'user',
      targetId: owner.id,
      after: { delivery },
    });
    await this.deliver(owner, delivery, password);
    return {
      userId: owner.id,
      password: delivery === 'COPY' ? password : null,
      change: { userIds: [owner.id], revokedFamilies },
    };
  }

  /**
   * L'e-mail et le téléphone 1 du compte sont les identifiants de connexion du propriétaire : changés
   * ensemble (déjà pris par un autre compte : `409 USER_IDENTIFIER_TAKEN`). Les sessions restent.
   * `email: null` retire l'adresse (décision n° 98) : le téléphone reste l'identifiant.
   */
  @Transactional()
  async updateOwnerIdentifiers(
    accountId: string,
    identifiers: { email?: string | null; phone?: string },
  ): Promise<void> {
    const owner = await this.repository.findOwner(accountId, OWNER_ROLE_CODES);
    if (!owner) throw Errors.notFound();
    const changes = {
      ...(identifiers.email !== undefined &&
        identifiers.email !== owner.email && { email: identifiers.email }),
      ...(identifiers.phone !== undefined &&
        identifiers.phone !== owner.phone && { phone: identifiers.phone }),
    };
    if (Object.keys(changes).length === 0) return;
    const taken = await this.admin.takenIdentifiers(changes, owner.id);
    if (taken.length > 0) throw AccessErrors.identifierTaken(taken);
    await this.repository.update(owner.id, owner.version, changes).catch((error: unknown) => {
      throw isUniqueViolation(error)
        ? AccessErrors.identifierTaken(Object.keys(changes) as IdentifierField[])
        : error;
    });
    await this.audit.record({
      action: 'identity.user.updated',
      targetType: 'user',
      targetId: owner.id,
      after: { changed: Object.keys(changes) },
    });
  }

  /**
   * Changement d'offre du compte (décision n° 94) : le propriétaire passe au rôle de gérant de la
   * nouvelle offre, droits relus et sessions coupées. Même rôle déjà en place : rien à faire.
   */
  @Transactional()
  async changeOffer(accountId: string, offer: AccountOffer): Promise<AccessChange> {
    const owner = await this.repository.findOwner(accountId, OWNER_ROLE_CODES);
    if (!owner) throw Errors.notFound();
    const target = OWNER_ROLE[offer];
    const before = await this.repository.roleCodes(owner.id);
    if (
      before.includes(target) &&
      before.every((code) => code === target || !OWNER_ROLE_CODES.includes(code))
    ) {
      return { userIds: [], revokedFamilies: [] };
    }
    const role = await this.repository.findSystemRoleId(target);
    if (!role) throw new Error(`Rôle livré absent : ${target} (pnpm db:seed)`);
    await this.repository.replaceOwnerRole(owner.id, OWNER_ROLE_CODES, role.id);
    // `auth_version` incrémentée : les jetons d'accès émis avant sont refusés
    await this.repository.update(owner.id, owner.version, {});
    const revokedFamilies = await this.revokeSessions(owner.id);
    await this.audit.record({
      action: 'identity.user.roles_changed',
      targetType: 'user',
      targetId: owner.id,
      before: { roles: before },
      after: { roles: [...before.filter((code) => !OWNER_ROLE_CODES.includes(code)), target] },
    });
    return { userIds: [owner.id], revokedFamilies };
  }

  /** Statut de tous les utilisateurs du compte (décision n° 79) ; coupés = sessions révoquées */
  @Transactional()
  async setStatus(accountId: string, status: 'ACTIVE' | 'DISABLED'): Promise<AccessChange> {
    const users = await this.repository.findAccountUsers(accountId);
    const revokedFamilies: string[] = [];
    for (const user of users) {
      if (user.status === status) continue;
      await this.repository.setStatus(user.id, user.version, status);
      if (status === 'DISABLED') revokedFamilies.push(...(await this.revokeSessions(user.id)));
      await this.audit.record({
        action: status === 'DISABLED' ? 'identity.user.disabled' : 'identity.user.enabled',
        targetType: 'user',
        targetId: user.id,
        before: { status: user.status },
        after: { status },
      });
    }
    return { userIds: users.map((u) => u.id), revokedFamilies };
  }

  /**
   * Suppression douce des utilisateurs du compte (décisions n° 61 et 67) : coupés, sessions révoquées,
   * e-mail et téléphone libérés.
   */
  @Transactional()
  async deleteUsers(accountId: string): Promise<AccessChange> {
    const users = await this.repository.findAccountUsers(accountId);
    const revokedFamilies: string[] = [];
    for (const user of users) {
      await this.repository.update(user.id, user.version, {
        status: 'DISABLED',
        deletedAt: this.clock.now(),
        email: null,
        phone: null,
      });
      revokedFamilies.push(...(await this.revokeSessions(user.id)));
      await this.audit.record({
        action: 'identity.user.deleted',
        targetType: 'user',
        targetId: user.id,
        before: {
          status: user.status,
          hasEmail: user.email !== null,
          hasPhone: user.phone !== null,
        },
        after: { status: 'DISABLED', hasEmail: false, hasPhone: false },
      });
    }
    return { userIds: users.map((u) => u.id), revokedFamilies };
  }

  /** À appeler après le commit de la transaction de l'appelant */
  applyAfterCommit(change: AccessChange): Promise<void> {
    return this.support.afterCommit(change.userIds, change.revokedFamilies);
  }

  private async provisionalPassword(): Promise<string> {
    const { minLength } = await this.support.passwordPolicy();
    return generatePassword(Math.max(GENERATED_PASSWORD_LENGTH, minLength));
  }

  private async revokeSessions(userId: string): Promise<string[]> {
    const families = await this.identity.activeFamilies(userId);
    await this.identity.revokeAllSessions(userId, this.clock.now());
    return families;
  }

  /** `EMAIL` : dernière étape de la transaction, un e-mail non parti annule tout (décision n° 61) */
  private async deliver(
    user: AccountUserRow,
    delivery: CredentialsDelivery,
    password: string,
  ): Promise<void> {
    if (delivery !== 'EMAIL') return;
    await this.mailer
      .send(
        {
          email: user.email!,
          identifier: user.email!,
          displayName: user.displayName,
          locale: user.locale,
          audience: user.audience,
        },
        password,
      )
      .catch(() => {
        throw AccessErrors.credentialsEmailFailed();
      });
  }
}
