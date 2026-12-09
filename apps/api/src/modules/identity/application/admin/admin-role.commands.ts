import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../../core/audit/audit.service.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../../core/clock/clock.js';
import { Transactional } from '../../../../core/database/transactions.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { CreateRoleBody, RoleDto, UpdateRoleBody } from '../../api/admin.schemas.js';
import { canDisableMfa, grantsBeyond, SUPER_ADMIN_ROLE } from '../../domain/access-guards.js';
import {
  AccessAdminRepository,
  type AdminRoleRow,
} from '../../infrastructure/access-admin.repository.js';
import { IdentityRepository } from '../../infrastructure/identity.repository.js';
import { FEATURE_KEYS } from '../../public/permissions.js';
import { AccessErrors } from './access-errors.js';
import { AccessAdminSupport, rightsOfRoles } from './access-admin.support.js';

export function toRoleDto(role: AdminRoleRow): RoleDto {
  return {
    id: role.id,
    code: role.code,
    name: role.name,
    audience: role.audience as RoleDto['audience'],
    isSystem: role.isSystem,
    mfaRequired: role.mfaRequired,
    holders: role._count.users,
    permissions: { ...rightsOfRoles([role]) },
    version: role.version,
  };
}

/**
 * Rôles du personnel et des livreurs (décision n° 50, DAT §10 « rôles livrés … modifiables par
 * l'Access Management ») : rôles personnalisés, droits des rôles livrés (sauf Super Admin).
 */
@Injectable()
export class AdminRoleCommands {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(IdentityRepository) private readonly identity: IdentityRepository,
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Transactional()
  async create(actor: Principal, body: CreateRoleBody): Promise<RoleDto> {
    this.support.checkPermissions(actor, body.permissions, FEATURE_KEYS);
    if (await this.repository.roleNameTaken(body.name)) throw AccessErrors.roleNameTaken();
    const role = await this.repository.createRole(body);
    await this.audit.record({
      action: 'identity.role.created',
      targetType: 'role',
      targetId: role.id,
      after: {
        name: role.name,
        audience: role.audience,
        mfaRequired: role.mfaRequired,
        permissions: { ...rightsOfRoles([role]) },
      },
    });
    return toRoleDto(role);
  }

  /**
   * Les titulaires reçoivent les nouveaux droits au prochain appel (`auth_version`, DAT §10) ; si la
   * double authentification devient exigée, leurs sessions sont coupées (prochaine connexion avec code).
   */
  async update(actor: Principal, roleId: string, body: UpdateRoleBody): Promise<RoleDto> {
    const { role, holders, families } = await this.updateInTransaction(actor, roleId, body);
    await this.support.afterCommit(holders, families);
    return role;
  }

  @Transactional()
  private async updateInTransaction(
    actor: Principal,
    roleId: string,
    body: UpdateRoleBody,
  ): Promise<{ role: RoleDto; holders: string[]; families: string[] }> {
    const role = await this.manageableRole(actor, roleId);
    if (body.permissions) {
      if (role.code === SUPER_ADMIN_ROLE) throw AccessErrors.roleLocked();
      this.support.checkPermissions(actor, body.permissions, FEATURE_KEYS);
    }
    if (body.name !== undefined && (await this.repository.roleNameTaken(body.name, roleId)))
      throw AccessErrors.roleNameTaken();
    const enablesMfa = body.mfaRequired === true && !role.mfaRequired;
    const disablesMfa = body.mfaRequired === false && role.mfaRequired;
    if (disablesMfa && !canDisableMfa(actor.permissions))
      throw AccessErrors.mfaDisableNeedsApproval();
    if (enablesMfa && (await this.repository.countHoldersWithoutEmail(roleId)) > 0)
      throw AccessErrors.mfaEmailRequired();

    await this.repository.updateRole(roleId, body.version, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.mfaRequired !== undefined ? { mfaRequired: body.mfaRequired } : {}),
    });
    if (body.permissions) await this.repository.setRolePermissions(roleId, body.permissions);

    const rightsChanged = body.permissions !== undefined || enablesMfa || disablesMfa;
    const holders = rightsChanged ? await this.repository.cutRightsOfRoleHolders(roleId) : [];
    const families: string[] = [];
    if (enablesMfa) {
      const now = this.clock.now();
      for (const userId of holders) {
        families.push(...(await this.identity.activeFamilies(userId)));
        await this.identity.revokeAllSessions(userId, now);
      }
    }

    const updated = (await this.repository.findRole(roleId))!;
    await this.audit.record({
      action: 'identity.role.updated',
      targetType: 'role',
      targetId: roleId,
      before: {
        name: role.name,
        mfaRequired: role.mfaRequired,
        permissions: { ...rightsOfRoles([role]) },
      },
      after: {
        name: updated.name,
        mfaRequired: updated.mfaRequired,
        permissions: { ...rightsOfRoles([updated]) },
        holdersAffected: holders.length,
      },
    });
    return { role: toRoleDto(updated), holders, families };
  }

  /** Un rôle livré n'est jamais supprimé ; un rôle personnalisé seulement sans titulaire. */
  @Transactional()
  async delete(actor: Principal, roleId: string, version: number): Promise<void> {
    const role = await this.manageableRole(actor, roleId);
    if (role.isSystem) throw AccessErrors.roleSystem();
    if (role._count.users > 0) throw AccessErrors.roleInUse();
    await this.repository.deleteRole(roleId, version).catch((error: unknown) => {
      // Attribué entre-temps : la clé étrangère de `user_roles` refuse
      const inUse = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
      throw inUse ? AccessErrors.roleInUse() : error;
    });
    await this.audit.record({
      action: 'identity.role.deleted',
      targetType: 'role',
      targetId: roleId,
      before: {
        name: role.name,
        audience: role.audience,
        permissions: { ...rightsOfRoles([role]) },
      },
    });
  }

  /** Rôle administrable, dont les droits ne dépassent pas ceux de l'auteur (garde-fou 1). */
  private async manageableRole(actor: Principal, roleId: string): Promise<AdminRoleRow> {
    const role = await this.repository.findRole(roleId);
    if (!role) throw Errors.notFound();
    const beyond = grantsBeyond(actor.permissions, rightsOfRoles([role]));
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
    return role;
  }
}
