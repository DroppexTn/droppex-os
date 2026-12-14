import { Inject, Injectable } from '@nestjs/common';
import type { PermissionLevel } from '../../../../core/auth/permission-level.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { DomainError, Errors } from '../../../../core/errors/domain-error.js';
import { SettingsService } from '../../../../core/settings/settings.service.js';
import { GeoFacade } from '../../../geo/public/geo.facade.js';
import type { AdminUserDto, ScopeInput } from '../../api/admin.schemas.js';
import {
  canManageUser,
  grantsBeyond,
  MANAGED_SCOPE_TYPES,
  type ManagedAudience,
  scopesWithin,
  driverScopeValid,
  SUPER_ADMIN_ROLE,
} from '../../domain/access-guards.js';
import { mergePermissions, type UserScopeRow } from '../../domain/effective-rights.js';
import { evaluatePassword, type PasswordWarning } from '../../domain/password-policy.js';
import {
  requiredScopeKind,
  type RoleScopeKind,
  scopeMatchesKind,
} from '../../domain/role-scope.js';
import {
  AccessAdminRepository,
  type AdminRoleRow,
  type AdminUserRow,
} from '../../infrastructure/access-admin.repository.js';
import { IdentitySettings } from '../identity.settings.js';
import { PrincipalCache } from '../principal-cache.js';
import { AccessErrors } from './access-errors.js';

/** Droits effectifs d'un compte (DAT §10) : niveau le plus fort de tous ses rôles. */
export const rightsOfRoles = (roles: readonly Pick<AdminRoleRow, 'permissions'>[]) =>
  mergePermissions(roles.flatMap((r) => r.permissions));

export function toAdminUserDto(user: AdminUserRow): AdminUserDto {
  const roles = user.roles.map((ur) => ur.role);
  return {
    id: user.id,
    audience: user.audience as ManagedAudience,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    status: user.status,
    locale: user.locale,
    mfaEnabled: user.mfaEnabled,
    weakPasswordAllowed: user.weakPasswordAllowed,
    roles: roles.map((r) => ({ id: r.id, code: r.code, name: r.name })),
    scopes: user.scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })),
    permissions: { ...rightsOfRoles(roles) },
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    version: user.version,
  };
}

/** Le compte est-il un Super Admin actif à périmètre global (garde-fou 3, décision n° 50) ? */
export function isActiveSuperAdmin(user: AdminUserRow): boolean {
  return (
    user.status === 'ACTIVE' &&
    user.roles.some((ur) => ur.role.code === SUPER_ADMIN_ROLE) &&
    user.scopes.some((s) => s.scopeType === 'GLOBAL')
  );
}

/**
 * Contrôles communs de l'administration des accès (décision n° 50, DAT §10) et coupure des droits
 * après la transaction.
 */
@Injectable()
export class AccessAdminSupport {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(GeoFacade) private readonly geo: GeoFacade,
    @Inject(PrincipalCache) private readonly cache: PrincipalCache,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /**
   * Compte à modifier : jamais soi-même (garde-fou 2), dans son périmètre (sinon 404, DAT §10) et sans
   * droits supérieurs aux siens (garde-fou 1 : sinon on pourrait prendre la main sur un compte plus fort).
   */
  async manageableUser(actor: Principal, userId: string): Promise<AdminUserRow> {
    if (userId === actor.userId) throw AccessErrors.self();
    const user = await this.visibleUser(actor, userId);
    const beyond = grantsBeyond(actor.permissions, rightsOfRoles(user.roles.map((ur) => ur.role)));
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
    return user;
  }

  /** Compte visible par l'auteur (lecture) ; hors périmètre = 404 (DAT §10). */
  async visibleUser(actor: Principal, userId: string): Promise<AdminUserRow> {
    const user = await this.repository.findUser(userId);
    if (!user || !canManageUser(actor.scope, user.scopes)) throw Errors.notFound();
    return user;
  }

  /** Rôles à attribuer : connus, administrables, du public du compte, sans droit au-delà des siens. */
  async rolesToGrant(
    actor: Principal,
    audience: ManagedAudience,
    roleIds: readonly string[],
  ): Promise<AdminRoleRow[]> {
    const unique = [...new Set(roleIds)];
    const roles = await this.repository.findRoles(unique);
    if (roles.length !== unique.length || roles.some((r) => r.accountId !== null))
      throw AccessErrors.roleNotFound();
    if (roles.some((r) => r.audience !== audience)) throw AccessErrors.roleAudienceMismatch();
    const beyond = grantsBeyond(actor.permissions, rightsOfRoles(roles));
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
    return roles;
  }

  /**
   * Périmètres : types disponibles, conformes au type imposé par les rôles du compte (le plus large,
   * décision n° 59), une seule agence pour un livreur (décision n° 58), pas plus large que le sien
   * (garde-fou 1), agences actives.
   */
  async scopesToGrant(
    actor: Principal,
    audience: ManagedAudience,
    scopes: readonly ScopeInput[],
    roles: readonly { scopeKind: RoleScopeKind | null }[],
  ): Promise<UserScopeRow[]> {
    const rows: UserScopeRow[] = [];
    const seen = new Set<string>();
    for (const s of scopes) {
      if (!(MANAGED_SCOPE_TYPES as readonly string[]).includes(s.scopeType))
        throw AccessErrors.scopeTypeNotSupported();
      const key = `${s.scopeType}:${s.scopeId ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ scopeType: s.scopeType, scopeId: s.scopeId ?? null });
    }
    if (audience === 'DRIVER' && !driverScopeValid(rows)) throw AccessErrors.driverSingleBranch();
    const expected = requiredScopeKind(roles);
    if (expected && !scopeMatchesKind(expected, rows))
      throw AccessErrors.scopeNotAllowedByRoles(expected);
    if (!scopesWithin(actor.scope, rows)) throw AccessErrors.beyondScope();
    const branchIds = rows.filter((r) => r.scopeType === 'BRANCH').map((r) => r.scopeId!);
    if (!(await this.geo.activeBranchesExist(branchIds))) throw AccessErrors.branchNotFound();
    return rows;
  }

  /** Décision n° 48 : sans e-mail, pas de code de connexion ; refusé si la 2FA du compte est activée. */
  assertMfaReachable(email: string | null, mfaEnabled: boolean): void {
    if (!email && mfaEnabled) throw AccessErrors.mfaEmailRequired();
  }

  /** Garde-fou (3), appelé dans la transaction **après** le changement. */
  async assertSuperAdminKept(): Promise<void> {
    if ((await this.repository.lockAndCountActiveSuperAdmins()) === 0)
      throw AccessErrors.lastSuperAdmin();
  }

  /** Fonctions hors catalogue refusées ; niveaux au-delà des siens refusés (garde-fou 1). */
  checkPermissions(
    actor: Principal,
    permissions: Readonly<Record<string, PermissionLevel>>,
    catalogue: readonly string[],
  ): void {
    const unknown = Object.keys(permissions).filter((key) => !catalogue.includes(key));
    if (unknown.length > 0) throw AccessErrors.unknownFeature(unknown.sort());
    const beyond = grantsBeyond(actor.permissions, permissions);
    if (beyond.length > 0) throw AccessErrors.beyondRights(beyond);
  }

  /**
   * Politique de mot de passe (DAT §10), comme `ChangePasswordCommand`, selon le réglage du compte
   * (décision n° 60) : refus pour les violations, avertissements renvoyés sinon.
   */
  async checkPassword(
    password: string,
    identifiers: (string | null)[],
    weakAllowed: boolean,
  ): Promise<PasswordWarning[]> {
    const { violations, warnings } = evaluatePassword(password, {
      weakAllowed,
      minLength: await this.settings.get(IdentitySettings.passwordMinLength),
      weakMinLength: await this.settings.get(IdentitySettings.weakPasswordMinLength),
      identifiers,
    });
    if (violations.length > 0) {
      throw new DomainError(
        'PASSWORD_POLICY_VIOLATED',
        422,
        'Mot de passe refusé',
        violations.map((violation) => ({ path: 'password', code: violation, message: violation })),
      );
    }
    return warnings;
  }

  /** Longueurs minimales en vigueur (décision n° 60), pour l'aide de l'interface */
  async passwordPolicy(): Promise<{ minLength: number; weakMinLength: number }> {
    return {
      minLength: await this.settings.get(IdentitySettings.passwordMinLength),
      weakMinLength: await this.settings.get(IdentitySettings.weakPasswordMinLength),
    };
  }

  /**
   * Après la transaction : droits relus au prochain appel (cache invalidé) ; familles de jetons
   * révoquées si les sessions ont été coupées (DAT §10).
   */
  async afterCommit(userIds: readonly string[], revokedFamilies: readonly string[] = []) {
    for (const id of new Set(userIds)) await this.cache.invalidate(id);
    await this.cache.markFamiliesRevoked(revokedFamilies);
  }
}
