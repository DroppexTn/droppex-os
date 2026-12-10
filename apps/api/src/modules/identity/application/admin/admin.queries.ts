import { Inject, Injectable } from '@nestjs/common';
import { PERMISSION_LEVELS } from '../../../../core/auth/permission-level.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import type { AdminUserDto, RoleDto, UserListQuery } from '../../api/admin.schemas.js';
import { AccessAdminRepository } from '../../infrastructure/access-admin.repository.js';
import { FEATURES } from '../../public/permissions.js';
import { AccessAdminSupport, toAdminUserDto } from './access-admin.support.js';
import { toRoleDto } from './admin-role.commands.js';

/** Lectures de l'administration des accès (décision n° 50) ; comptes filtrés par périmètre (DAT §10). */
@Injectable()
export class AdminQueries {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
  ) {}

  /** Catalogue des fonctions de droits (DAT §10) et des 4 niveaux. */
  catalogue() {
    return {
      levels: [...PERMISSION_LEVELS],
      features: Object.entries(FEATURES).map(([key, description]) => ({ key, description })),
    };
  }

  /** Longueurs minimales des mots de passe (décision n° 60) */
  passwordPolicy() {
    return this.support.passwordPolicy();
  }

  async listRoles(): Promise<RoleDto[]> {
    return (await this.repository.listRoles()).map(toRoleDto);
  }

  async getRole(roleId: string): Promise<RoleDto> {
    const role = await this.repository.findRole(roleId);
    if (!role) throw Errors.notFound();
    return toRoleDto(role);
  }

  /** Pagination par curseur (DAT §8) : une ligne de plus que la page dit s'il en reste. */
  async listUsers(
    actor: Principal,
    query: UserListQuery,
  ): Promise<{ items: AdminUserDto[]; nextCursor: string | null }> {
    const rows = await this.repository.listUsers(actor.scope, query);
    const page = rows.slice(0, query.limit);
    return {
      items: page.map(toAdminUserDto),
      nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
    };
  }

  async getUser(actor: Principal, userId: string): Promise<AdminUserDto> {
    return toAdminUserDto(await this.support.visibleUser(actor, userId));
  }
}
