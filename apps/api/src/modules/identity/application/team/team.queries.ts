import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../../core/auth/principal.js';
import type { TeamRoleDto } from '../../api/team.schemas.js';
import type { TeamMemberDto } from '../../public/team-member.js';
import { isAssignableProfile, TEAM_PROFILES } from '../../domain/team-rules.js';
import { AccessAdminRepository } from '../../infrastructure/access-admin.repository.js';
import { TeamAccess } from './team-access.js';

/** Propriétaire d'abord, puis par nom (sans casse), puis par identifiant : ordre stable */
export function sortMembers(members: readonly TeamMemberDto[]): TeamMemberDto[] {
  return [...members].sort(
    (a, b) =>
      Number(b.owner) - Number(a.owner) ||
      a.displayName.localeCompare(b.displayName, 'fr', { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  );
}

/**
 * Lecture de l'équipe d'un compte client (DS-04 §3), permise quelle que soit l'offre (décision
 * n° 107 : gelée en Lite, pas cachée).
 */
@Injectable()
export class TeamQueries {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(TeamAccess) private readonly access: TeamAccess,
  ) {}

  async listMembers(actor: Principal): Promise<TeamMemberDto[]> {
    const account = await this.access.account(actor);
    return this.listForAccount(account.id);
  }

  /** Équipe d'un compte connu de l'appelant (façade pour `accounts`, back-office en lecture) */
  async listForAccount(accountId: string): Promise<TeamMemberDto[]> {
    const users = await this.repository.listAccountUsers(accountId);
    return sortMembers(await this.access.toDtos(accountId, users));
  }

  async getMember(actor: Principal, userId: string): Promise<TeamMemberDto> {
    const account = await this.access.account(actor);
    return this.access.toDto(account.id, await this.access.visibleMember(account.id, userId));
  }

  /** Profils attribuables (DS-04 §3.1), dans l'ordre du cahier ; `assignable` selon la ligne 9 */
  async listProfiles(actor: Principal): Promise<TeamRoleDto[]> {
    await this.access.account(actor);
    const roles = await this.repository.findSystemRoles(TEAM_PROFILES);
    return TEAM_PROFILES.flatMap((code) => {
      const role = roles.find((r) => r.code === code);
      return role
        ? [{ id: role.id, code, name: role.name, assignable: isAssignableProfile(code) }]
        : [];
    });
  }
}
