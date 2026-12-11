import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../../core/audit/audit.service.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../../core/clock/clock.js';
import { Transactional } from '../../../../core/database/transactions.js';
import { Errors } from '../../../../core/errors/domain-error.js';
import type { CreateRoleBody, RoleDto, UpdateRoleBody } from '../../api/admin.schemas.js';
import { grantsBeyond, SUPER_ADMIN_ROLE } from '../../domain/access-guards.js';
import {
  AccessAdminRepository,
  type AdminRoleRow,
} from '../../infrastructure/access-admin.repository.js';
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
    scopeKind: role.scopeKind,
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
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Transactional()
  async create(actor: Principal, body: CreateRoleBody): Promise<RoleDto> {
    this.support.checkPermissions(actor, body.permissions, FEATURE_KEYS);
    // Décision n° 58 : un livreur a une seule agence, donc un rôle livreur aussi
    if (body.audience === 'DRIVER' && body.scopeKind !== 'SINGLE_BRANCH')
      throw AccessErrors.driverSingleBranch();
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
        scopeKind: role.scopeKind,
        permissions: { ...rightsOfRoles([role]) },
      },
    });
    return toRoleDto(role);
  }

  /**
   * Nom, sensibilité et droits. Les titulaires reçoivent les nouveaux droits au prochain appel
   * (`auth_version`, DAT §10). La sensibilité (`mfaRequired`, décision n° 56) ne fait que proposer la
   * 2FA aux comptes créés ensuite : la 2FA des titulaires ne change pas (décision n° 55).
   */
  async update(actor: Principal, roleId: string, body: UpdateRoleBody): Promise<RoleDto> {
    const { role, holders } = await this.updateInTransaction(actor, roleId, body);
    await this.support.afterCommit(holders);
    return role;
  }

  @Transactional()
  private async updateInTransaction(
    actor: Principal,
    roleId: string,
    body: UpdateRoleBody,
  ): Promise<{ role: RoleDto; holders: string[] }> {
    const role = await this.manageableRole(actor, roleId);
    if (body.permissions) {
      if (role.code === SUPER_ADMIN_ROLE) throw AccessErrors.roleLocked();
      this.support.checkPermissions(actor, body.permissions, FEATURE_KEYS);
    }
    // Le Super Admin reste toujours sensible, comme ses droits restent complets (décision n° 56)
    if (
      body.mfaRequired !== undefined &&
      body.mfaRequired !== role.mfaRequired &&
      role.code === SUPER_ADMIN_ROLE
    )
      throw AccessErrors.roleLocked();
    // Décision n° 59 : le Super Admin reste Global ; un rôle livreur reste à une seule agence (n° 58).
    // Les titulaires gardent leur périmètre : il devra convenir à leur prochain changement.
    if (body.scopeKind !== undefined && body.scopeKind !== role.scopeKind) {
      if (role.code === SUPER_ADMIN_ROLE) throw AccessErrors.roleLocked();
      if (role.audience === 'DRIVER') throw AccessErrors.driverSingleBranch();
    }
    if (body.name !== undefined && (await this.repository.roleNameTaken(body.name, roleId)))
      throw AccessErrors.roleNameTaken();
    await this.repository.updateRole(roleId, body.version, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.mfaRequired !== undefined ? { mfaRequired: body.mfaRequired } : {}),
      ...(body.scopeKind !== undefined ? { scopeKind: body.scopeKind } : {}),
    });
    if (body.permissions) await this.repository.setRolePermissions(roleId, body.permissions);

    const holders = body.permissions ? await this.repository.cutRightsOfRoleHolders(roleId) : [];
    const updated = (await this.repository.findRole(roleId))!;
    await this.audit.record({
      action: 'identity.role.updated',
      targetType: 'role',
      targetId: roleId,
      before: {
        name: role.name,
        mfaRequired: role.mfaRequired,
        scopeKind: role.scopeKind,
        permissions: { ...rightsOfRoles([role]) },
      },
      after: {
        name: updated.name,
        mfaRequired: updated.mfaRequired,
        scopeKind: updated.scopeKind,
        permissions: { ...rightsOfRoles([updated]) },
        holdersAffected: holders.length,
      },
    });
    return { role: toRoleDto(updated), holders };
  }

  /**
   * Un rôle livré n'est jamais supprimé ; un rôle personnalisé seulement sans titulaire (comptes supprimés
   * exclus). Suppression douce (décision n° 67) : la ligne et ses droits restent pour l'historique.
   */
  @Transactional()
  async delete(actor: Principal, roleId: string, version: number): Promise<void> {
    const role = await this.manageableRole(actor, roleId);
    if (role.isSystem) throw AccessErrors.roleSystem();
    // Verrou de la ligne du rôle puis décompte : une attribution concurrente ne passe pas entre les deux
    if ((await this.repository.lockAndCountRoleHolders(roleId)) > 0) throw AccessErrors.roleInUse();
    await this.repository.deleteRole(roleId, version, this.clock.now());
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
