import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../core/audit/audit.service.js';
import { CLOCK, type Clock } from '../../../core/clock/clock.js';
import { Transactional } from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import {
  AccountOwnerService,
  type AccessChange,
  type AccountOffer,
  type AccountOwnerInput,
  type CredentialsDelivery,
  type IssuedAccountCredentials,
} from '../application/account-owner.service.js';
import { PrincipalCache } from '../application/principal-cache.js';
import { TeamQueries } from '../application/team/team.queries.js';
import type { TeamMemberDto } from './team-member.js';
import { satisfies } from '../../../core/auth/permission-level.js';
import { effectiveScope, mergePermissions } from '../domain/effective-rights.js';
import { IdentityRepository } from '../infrastructure/identity.repository.js';

/** Borne de la recherche du personnel par nom (recherche des comptes clients) */
const STAFF_NAME_SEARCH_LIMIT = 200;

export type {
  AccessChange,
  AccountOffer,
  AccountOwnerInput,
  CredentialsDelivery,
  IssuedAccountCredentials,
} from '../application/account-owner.service.js';
export { normalizeEmail, normalizePhone } from '../domain/identifiers.js';

export interface UserSummary {
  id: string;
  displayName: string;
  audience: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
  active: boolean;
}

/** Membre du personnel qui peut gérer des comptes clients (décision n° 93) : nom et périmètre agence */
export interface AccountManager {
  id: string;
  displayName: string;
  global: boolean;
  branchIds: readonly string[];
}

/** Façade du module `identity` (DAT §5, §6) : seul point d'entrée des autres modules. */
@Injectable()
export class IdentityFacade {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AccountOwnerService) private readonly accountOwners: AccountOwnerService,
    @Inject(TeamQueries) private readonly team: TeamQueries,
  ) {}

  /**
   * Équipe d'un compte client (propriétaire et collaborateurs, DS-04 §3 ; décision n° 106), en lecture,
   * pour la fiche du compte dans le back-office. Le compte a été vérifié par l'appelant.
   */
  listAccountTeam(accountId: string): Promise<TeamMemberDto[]> {
    return this.team.listForAccount(accountId);
  }

  // Comptes clients (module `accounts`, décisions n° 70, 71 et 79). Ces méthodes rejoignent la
  // transaction de l'appelant ; `applyAccessChange` s'appelle après son commit.

  /** Crée le propriétaire du compte et lui remet ses accès ; à appeler en dernier dans la transaction */
  createAccountOwner(input: AccountOwnerInput): Promise<IssuedAccountCredentials> {
    return this.accountOwners.createOwner(input);
  }

  issueAccountOwnerCredentials(
    accountId: string,
    delivery: CredentialsDelivery,
  ): Promise<IssuedAccountCredentials> {
    return this.accountOwners.issueCredentials(accountId, delivery);
  }

  updateAccountOwnerIdentifiers(
    accountId: string,
    identifiers: { email?: string | null; phone?: string },
  ): Promise<void> {
    return this.accountOwners.updateOwnerIdentifiers(accountId, identifiers);
  }

  /** Décision n° 94 : rôle de gérant de la nouvelle offre, sessions du propriétaire coupées */
  changeAccountOwnerOffer(accountId: string, offer: AccountOffer): Promise<AccessChange> {
    return this.accountOwners.changeOffer(accountId, offer);
  }

  setAccountUsersStatus(accountId: string, status: 'ACTIVE' | 'DISABLED'): Promise<AccessChange> {
    return this.accountOwners.setStatus(accountId, status);
  }

  deleteAccountUsers(accountId: string): Promise<AccessChange> {
    return this.accountOwners.deleteUsers(accountId);
  }

  applyAccessChange(change: AccessChange): Promise<void> {
    return this.accountOwners.applyAfterCommit(change);
  }

  /**
   * Personnel actif dont les droits effectifs donnent `accounts` Édition ou plus : commerciaux
   * responsables possibles d'un compte client (décision n° 93). Nom et agences seulement.
   */
  async listAccountManagers(): Promise<AccountManager[]> {
    const users = await this.repository.findStaffGranted('accounts', ['WRITE', 'APPROVE']);
    return users
      .filter((user) =>
        satisfies(
          mergePermissions(user.roles.flatMap((ur) => ur.role.permissions)).accounts,
          'WRITE',
        ),
      )
      .map((user) => {
        const scope = effectiveScope(user.scopes);
        return {
          id: user.id,
          displayName: user.displayName,
          global: scope.global,
          branchIds: scope.branchIds,
        };
      });
  }

  /** Noms d'affichage d'utilisateurs non supprimés, en une requête (listes d'un autre module) */
  async getDisplayNames(ids: readonly string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.repository.findDisplayNames(unique);
    return new Map(rows.map((row) => [row.id, row.displayName]));
  }

  /**
   * Personnel dont le nom contient `q` (recherche des comptes clients par commercial responsable,
   * décision n° 93) : identifiants seuls, au plus 200, actifs ou non.
   */
  async findStaffIdsByName(q: string): Promise<string[]> {
    const text = q.trim();
    if (text.length === 0) return [];
    const rows = await this.repository.findStaffIdsByName(text, STAFF_NAME_SEARCH_LIMIT);
    return rows.map((row) => row.id);
  }

  async getUserSummary(userId: string): Promise<UserSummary | null> {
    const user = await this.repository.findWithRights(userId);
    return user
      ? {
          id: user.id,
          displayName: user.displayName,
          audience: user.audience,
          active: user.status === 'ACTIVE',
        }
      : null;
  }

  /**
   * Coupe un compte et toutes ses sessions (DAT §10 : « Désactiver la fiche coupe le compte et ses
   * sessions »). Pour `hr`, quand la fiche employé existera.
   */
  async disableUser(userId: string): Promise<void> {
    const families = await this.disableInTransaction(userId);
    await this.cache.invalidate(userId);
    await this.cache.markFamiliesRevoked(families);
  }

  @Transactional()
  private async disableInTransaction(userId: string): Promise<string[]> {
    const user = await this.repository.findWithRights(userId);
    if (!user) throw Errors.notFound();
    const families = await this.repository.activeFamilies(userId);
    await this.repository.disableUser(userId, this.clock.now());
    await this.audit.record({
      action: 'identity.user.disabled',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status },
      after: { status: 'DISABLED' },
    });
    return families;
  }
}
