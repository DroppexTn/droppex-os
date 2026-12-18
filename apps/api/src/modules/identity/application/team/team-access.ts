import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../../core/auth/principal.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import {
  CLIENT_ACCOUNT_SUMMARY,
  type ClientAccountSummary,
  type ClientAccountSummaryReader,
} from '../../../../core/scope/client-account-summary.js';
import type { TeamMemberDto } from '../../public/team-member.js';
import { grantsBeyond } from '../../domain/access-guards.js';
import {
  assignedSubAccountIds,
  isAssignableProfile,
  isOwnerRole,
  isTeamProfile,
} from '../../domain/team-rules.js';
import {
  AccessAdminRepository,
  type AdminRoleRow,
  type AdminUserRow,
} from '../../infrastructure/access-admin.repository.js';
import { AccessErrors } from '../admin/access-errors.js';
import { rightsOfRoles } from '../admin/access-admin.support.js';
import { TeamErrors } from './team-errors.js';

/**
 * Membre de l'équipe tel que le portail et le back-office le lisent (DS-04 §3). Les boutiques
 * affectées sont limitées aux boutiques actives du compte : une boutique supprimée (décision
 * n° 104, suppression douce) ne s'affiche plus et n'est plus renvoyée par la fiche, sinon le
 * serveur la refuserait (`SUB_ACCOUNT_NOT_FOUND`) ; la ligne de périmètre restante ne donne
 * accès à rien (`accounts` ne lit que les boutiques non supprimées).
 */
export function toTeamMemberDto(
  user: AdminUserRow,
  activeSubAccountIds: ReadonlySet<string>,
): TeamMemberDto {
  const roles = user.roles.map((ur) => ur.role);
  const owner = roles.some((r) => isOwnerRole(r.code));
  const profile = roles.find((r) => isTeamProfile(r.code)) ?? roles[0] ?? null;
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    status: user.status,
    locale: user.locale,
    owner,
    role: owner || !profile ? null : { id: profile.id, code: profile.code, name: profile.name },
    subAccountIds: assignedSubAccountIds(user.scopes).filter((id) => activeSubAccountIds.has(id)),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    version: user.version,
  };
}

/**
 * Contrôles communs de l'équipe d'un compte Pro Sender (DS-04 §3, DAT §10, décisions n° 106 et 107).
 * `identity` ne connaît que l'identifiant du compte ; son offre et ses boutiques viennent du port
 * `CLIENT_ACCOUNT_SUMMARY` fourni par `accounts`.
 */
@Injectable()
export class TeamAccess {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(CLIENT_ACCOUNT_SUMMARY) private readonly summaries: ClientAccountSummaryReader,
  ) {}

  /** Compte client de l'appelant (périmètre `ACCOUNT`), non supprimé ; sinon `404 ACCOUNT_NOT_FOUND` */
  async account(actor: Principal): Promise<ClientAccountSummary> {
    const accountId = actor.scope.accountIds[0];
    const summary = accountId ? await this.summaries.findClientAccountSummary(accountId) : null;
    if (!summary) throw TeamErrors.accountNotFound();
    return summary;
  }

  /** DTO des membres, boutiques affectées limitées aux boutiques actives du compte */
  async toDtos(accountId: string, users: readonly AdminUserRow[]): Promise<TeamMemberDto[]> {
    const active = new Set(await this.summaries.activeSubAccountIds(accountId));
    return users.map((user) => toTeamMemberDto(user, active));
  }

  async toDto(accountId: string, user: AdminUserRow): Promise<TeamMemberDto> {
    const [dto] = await this.toDtos(accountId, [user]);
    return dto!;
  }

  /** Décision n° 107 : l'équipe ne se gère qu'en Pro Sender (lecture toujours permise) */
  async writableAccount(actor: Principal): Promise<ClientAccountSummary> {
    const summary = await this.account(actor);
    if (summary.offer !== 'PRO') throw TeamErrors.requiresPro();
    return summary;
  }

  /** Membre du compte, lisible ; hors du compte ou supprimé : 404 */
  async visibleMember(accountId: string, userId: string): Promise<AdminUserRow> {
    const user = await this.repository.findAccountUser(accountId, userId);
    if (!user) throw Errors.notFound();
    return user;
  }

  /**
   * Membre à modifier : jamais soi-même (`403 ACCESS_SELF_FORBIDDEN`), jamais le propriétaire du compte
   * (`403 TEAM_OWNER_PROTECTED` : ses accès sont remis par Droppex, décision n° 70), jamais un membre
   * aux droits supérieurs aux siens (DAT §10).
   */
  async manageableMember(
    actor: Principal,
    accountId: string,
    userId: string,
  ): Promise<AdminUserRow> {
    if (userId === actor.userId) throw AccessErrors.self();
    const user = await this.visibleMember(accountId, userId);
    if (user.roles.some((ur) => isOwnerRole(ur.role.code))) throw TeamErrors.ownerProtected();
    const beyond = grantsBeyond(actor.permissions, rightsOfRoles(user.roles.map((ur) => ur.role)));
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
    return user;
  }

  /**
   * Profil à attribuer (DS-04 §3.1) : rôle livré du public marchand parmi les quatre profils de
   * collaborateur, sans droit au-delà de ceux du gérant (DAT §10 : « sans jamais dépasser ses propres
   * droits »).
   */
  async profileToGrant(actor: Principal, roleId: string): Promise<AdminRoleRow> {
    const [role] = await this.repository.findRoles([roleId]);
    if (!role) throw AccessErrors.roleNotFound();
    if (!role.isSystem || role.accountId !== null || role.audience !== 'MERCHANT')
      throw TeamErrors.roleNotAllowed();
    if (!isTeamProfile(role.code)) throw TeamErrors.roleNotAllowed();
    const beyond = grantsBeyond(actor.permissions, rightsOfRoles([role]));
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
    return role;
  }

  /**
   * Boutiques affectées (DS-04 §3.1 ligne 9) : aucune pour un profil qui voit toutes les boutiques
   * (`422 TEAM_ASSIGNMENT_NOT_ALLOWED`) ; chacune active et du compte (`422 SUB_ACCOUNT_NOT_FOUND`).
   */
  async assignmentsToGrant(
    role: AdminRoleRow,
    subAccountIds: readonly string[],
    accountId: string,
  ): Promise<string[]> {
    const unique = [...new Set(subAccountIds)];
    if (unique.length === 0) return [];
    if (!isAssignableProfile(role.code)) throw TeamErrors.assignmentNotAllowed();
    const active = new Set(await this.summaries.activeSubAccountIds(accountId));
    if (unique.some((id) => !active.has(id))) throw TeamErrors.subAccountNotFound();
    return unique;
  }
}
