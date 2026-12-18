import { Inject, Injectable } from '@nestjs/common';
import type { PermissionLevel } from '../../../core/auth/permission-level.js';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import { type PageQuery, toSkipTake } from '../../../core/http/pagination.js';
import type { ScopeContext } from '../../../core/scope/scope.js';
import type { Locale, Prisma, UserStatus } from '../../../generated/prisma/client.js';
import {
  MANAGED_AUDIENCES,
  type ManagedAudience,
  SUPER_ADMIN_ROLE,
} from '../domain/access-guards.js';
import type { UserScopeRow } from '../domain/effective-rights.js';
import type { RoleScopeKind } from '../domain/role-scope.js';

const withRights = {
  // Un rôle supprimé ne donne plus aucun droit (décision n° 67)
  roles: {
    where: { role: { deletedAt: null } },
    include: { role: { include: { permissions: true } } },
  },
  scopes: true,
} satisfies Prisma.UserInclude;

export type AdminUserRow = Prisma.UserGetPayload<{ include: typeof withRights }>;

const roleDetail = {
  permissions: true,
  // Titulaires : comptes non supprimés seulement (décision n° 61)
  _count: { select: { users: { where: { user: { deletedAt: null } } } } },
} satisfies Prisma.RoleInclude;

export type AdminRoleRow = Prisma.RoleGetPayload<{ include: typeof roleDetail }>;

export interface UserListFilter {
  q?: string;
  status?: UserStatus;
  audience?: ManagedAudience;
  roleId?: string;
  branchId?: string;
}

/**
 * Rôles administrables par `/admin` : personnel et livreurs, hors rôles d'un compte Pro (décision n° 50),
 * hors rôles supprimés (décision n° 67).
 */
const managedRoles = {
  accountId: null,
  deletedAt: null,
  audience: { in: [...MANAGED_AUDIENCES] },
} satisfies Prisma.RoleWhereInput;

/**
 * Comptes visibles d'un auteur (décision n° 50, même règle que `canManageUser`) : tous s'il est global,
 * sinon ceux rattachés à au moins une de ses agences et à aucun autre périmètre que ses agences.
 */
function visibleTo(scope: ScopeContext): Prisma.UserWhereInput {
  if (scope.global) return {};
  const branchIds = [...scope.branchIds];
  return {
    AND: [
      { scopes: { some: { scopeType: 'BRANCH', scopeId: { in: branchIds } } } },
      {
        scopes: {
          none: {
            OR: [
              { scopeType: { not: 'BRANCH' } },
              { scopeType: 'BRANCH', scopeId: { notIn: branchIds } },
            ],
          },
        },
      },
    ],
  };
}

/** Utilisateurs d’un compte client (équipe Pro) : périmètre `ACCOUNT` sur ce compte, non supprimés */
const ofClientAccount = (accountId: string): Prisma.UserWhereInput => ({
  audience: 'MERCHANT',
  deletedAt: null,
  scopes: { some: { scopeType: 'ACCOUNT', scopeId: accountId } },
});

/** Filtres de la liste des comptes, dans le périmètre de l'auteur */
function userListWhere(scope: ScopeContext, filter: UserListFilter): Prisma.UserWhereInput {
  const q = filter.q?.trim();
  return {
    AND: [
      visibleTo(scope),
      // Décision n° 61 : un compte supprimé n’apparaît plus
      { deletedAt: null },
      { audience: filter.audience ?? { in: [...MANAGED_AUDIENCES] } },
      filter.status ? { status: filter.status } : {},
      filter.roleId ? { roles: { some: { roleId: filter.roleId } } } : {},
      filter.branchId
        ? { scopes: { some: { scopeType: 'BRANCH', scopeId: filter.branchId } } }
        : {},
      q
        ? {
            OR: [
              { displayName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q.toLowerCase() } },
              { phone: { contains: q.replace(/[\s.()-]/g, '') } },
            ],
          }
        : {},
    ],
  };
}

/** Accès à la base de l'administration des accès (DAT §6 « infrastructure », décision n° 50). */
@Injectable()
export class AccessAdminRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  // Comptes

  /**
   * Page numérotée (décision n° 96) : les plus récents d'abord (id UUID v7, classé dans le temps,
   * unique : l'ordre reste stable d'une page à l'autre).
   */
  listUsers(scope: ScopeContext, filter: UserListFilter, page: PageQuery): Promise<AdminUserRow[]> {
    return this.db.user.findMany({
      where: userListWhere(scope, filter),
      include: withRights,
      orderBy: { id: 'desc' },
      ...toSkipTake(page),
    });
  }

  /** Nombre de comptes qui répondent aux mêmes filtres que `listUsers` */
  countUsers(scope: ScopeContext, filter: UserListFilter): Promise<number> {
    return this.db.user.count({ where: userListWhere(scope, filter) });
  }

  findUser(id: string): Promise<AdminUserRow | null> {
    return this.db.user.findFirst({
      where: { id, audience: { in: [...MANAGED_AUDIENCES] }, deletedAt: null },
      include: withRights,
    });
  }

  // Équipe d’un compte client (DS-04 §3, décision n° 106)

  /**
   * Utilisateurs d’un compte client avec leurs droits : audience `MERCHANT`, périmètre `ACCOUNT` sur ce
   * compte, non supprimés (décision n° 61) ; les plus anciens d’abord (le propriétaire en tête).
   */
  listAccountUsers(accountId: string): Promise<AdminUserRow[]> {
    return this.db.user.findMany({
      where: ofClientAccount(accountId),
      include: withRights,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  findAccountUser(accountId: string, id: string): Promise<AdminUserRow | null> {
    return this.db.user.findFirst({
      where: { id, ...ofClientAccount(accountId) },
      include: withRights,
    });
  }

  /** Rôles livrés par leurs codes (profils de l’équipe Pro), non supprimés */
  findSystemRoles(codes: readonly string[]): Promise<AdminRoleRow[]> {
    return this.db.role.findMany({
      where: { code: { in: [...codes] }, isSystem: true, accountId: null, deletedAt: null },
      include: roleDetail,
    });
  }

  /** Identifiants (e-mail, téléphone) déjà portés par un autre compte ; vide si aucun */
  async takenIdentifiers(
    identifiers: { email?: string | null; phone?: string | null },
    exceptUserId?: string,
  ): Promise<('email' | 'phone')[]> {
    const or: Prisma.UserWhereInput[] = [];
    if (identifiers.email) or.push({ email: identifiers.email });
    if (identifiers.phone) or.push({ phone: identifiers.phone });
    if (or.length === 0) return [];
    const found = await this.db.user.findMany({
      where: { OR: or, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) },
      select: { email: true, phone: true },
      take: 2,
    });
    const taken: ('email' | 'phone')[] = [];
    if (identifiers.email && found.some((u) => u.email === identifiers.email)) taken.push('email');
    if (identifiers.phone && found.some((u) => u.phone === identifiers.phone)) taken.push('phone');
    return taken;
  }

  /**
   * Création d’un compte avec ses rôles et périmètres : personnel et livreurs (`/admin`, décision
   * n° 50) ou collaborateur d’un compte client (`/team`, décision n° 106).
   */
  createUser(data: {
    audience: ManagedAudience | 'MERCHANT';
    email: string | null;
    phone: string | null;
    displayName: string;
    passwordHash: string;
    locale: Locale;
    mfaEnabled: boolean;
    weakPasswordAllowed: boolean;
    createdBy: string;
    roleIds: readonly string[];
    scopes: readonly UserScopeRow[];
  }): Promise<AdminUserRow> {
    const { roleIds, scopes, ...user } = data;
    return this.db.user.create({
      data: {
        ...user,
        roles: { create: roleIds.map((roleId) => ({ roleId })) },
        scopes: {
          create: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })),
        },
      },
      include: withRights,
    });
  }

  /**
   * Modification conditionnée par `version` : 0 ligne = modifié entre-temps (409, DAT §8).
   * `cutRights` : rôles, périmètres, statut, mot de passe ou double authentification changent, les
   * jetons d'accès émis avant sont refusés (`auth_version`, DAT §10).
   */
  async updateUser(
    id: string,
    version: number,
    data: Prisma.UserUncheckedUpdateManyInput,
    { cutRights = false } = {},
  ): Promise<void> {
    const { count } = await this.db.user.updateMany({
      where: { id, version },
      data: {
        ...data,
        version: { increment: 1 },
        ...(cutRights ? { authVersion: { increment: 1 } } : {}),
      },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  async replaceRoles(userId: string, roleIds: readonly string[]): Promise<void> {
    await this.db.userRole.deleteMany({ where: { userId } });
    await this.db.userRole.createMany({ data: roleIds.map((roleId) => ({ userId, roleId })) });
  }

  async replaceScopes(userId: string, scopes: readonly UserScopeRow[]): Promise<void> {
    await this.db.userScope.deleteMany({ where: { userId } });
    await this.db.userScope.createMany({
      data: scopes.map((s) => ({ userId, scopeType: s.scopeType, scopeId: s.scopeId })),
    });
  }

  /**
   * Garde-fou (3) de la décision n° 50 : nombre de Super Admin actifs à périmètre global. Le verrou sur
   * la ligne du rôle sérialise les actions concurrentes qui pourraient retirer les deux derniers.
   */
  async lockAndCountActiveSuperAdmins(): Promise<number> {
    await this.db
      .$queryRaw`SELECT id FROM identity.roles WHERE code = ${SUPER_ADMIN_ROLE} FOR UPDATE`;
    return this.db.user.count({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        roles: { some: { role: { code: SUPER_ADMIN_ROLE } } },
        scopes: { some: { scopeType: 'GLOBAL' } },
      },
    });
  }

  // Rôles

  listRoles(): Promise<AdminRoleRow[]> {
    return this.db.role.findMany({
      where: managedRoles,
      include: roleDetail,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  findRole(id: string): Promise<AdminRoleRow | null> {
    return this.db.role.findFirst({ where: { id, ...managedRoles }, include: roleDetail });
  }

  findRoles(ids: readonly string[]): Promise<AdminRoleRow[]> {
    // Un rôle supprimé ne s'attribue plus (décision n° 67)
    return this.db.role.findMany({
      where: { id: { in: [...ids] }, deletedAt: null },
      include: roleDetail,
    });
  }

  /** Nom déjà pris par un autre rôle du personnel (comparaison sans casse) ; libéré par la suppression. */
  async roleNameTaken(name: string, exceptRoleId?: string): Promise<boolean> {
    const found = await this.db.role.findFirst({
      where: {
        accountId: null,
        deletedAt: null,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptRoleId ? { id: { not: exceptRoleId } } : {}),
      },
      select: { id: true },
    });
    return found !== null;
  }

  createRole(data: {
    name: string;
    audience: ManagedAudience;
    mfaRequired: boolean;
    scopeKind: RoleScopeKind;
    permissions: Readonly<Record<string, PermissionLevel>>;
  }): Promise<AdminRoleRow> {
    const { permissions, ...role } = data;
    return this.db.role.create({
      data: {
        ...role,
        isSystem: false,
        permissions: {
          create: Object.entries(permissions).map(([featureKey, level]) => ({ featureKey, level })),
        },
      },
      include: roleDetail,
    });
  }

  async updateRole(
    id: string,
    version: number,
    data: { name?: string; mfaRequired?: boolean; scopeKind?: RoleScopeKind },
  ): Promise<void> {
    const { count } = await this.db.role.updateMany({
      where: { id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  /** Niveaux écrits même à HIDDEN : une ligne gardée n'est jamais recréée par le seed (décision n° 50). */
  async setRolePermissions(
    roleId: string,
    permissions: Readonly<Record<string, PermissionLevel>>,
  ): Promise<void> {
    for (const [featureKey, level] of Object.entries(permissions)) {
      await this.db.rolePermission.upsert({
        where: { roleId_featureKey: { roleId, featureKey } },
        create: { roleId, featureKey, level },
        update: { level },
      });
    }
  }

  /**
   * Titulaires non supprimés du rôle, sous verrou de sa ligne : une attribution (clé étrangère de
   * `user_roles`) attend la fin de la suppression, et inversement.
   */
  async lockAndCountRoleHolders(roleId: string): Promise<number> {
    await this.db.$queryRaw`SELECT id FROM identity.roles WHERE id = ${roleId}::uuid FOR UPDATE`;
    return this.db.userRole.count({ where: { roleId, user: { deletedAt: null } } });
  }

  /** Comptes non supprimés qui ont cette agence dans leur périmètre (décision n° 68). */
  countAccountsInBranch(branchId: string): Promise<number> {
    return this.db.user.count({
      where: { deletedAt: null, scopes: { some: { scopeType: 'BRANCH', scopeId: branchId } } },
    });
  }

  /** Suppression douce (décision n° 67) : la ligne et ses droits sont gardés pour l'historique. */
  async deleteRole(id: string, version: number, at: Date): Promise<void> {
    const { count } = await this.db.role.updateMany({
      where: { id, version, deletedAt: null },
      data: { deletedAt: at, version: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  /** Titulaires du rôle : leurs droits changent, leurs jetons d'accès sont refusés (DAT §10). */
  async cutRightsOfRoleHolders(roleId: string): Promise<string[]> {
    const holders = await this.db.userRole.findMany({
      where: { roleId },
      select: { userId: true },
    });
    const ids = holders.map((h) => h.userId);
    if (ids.length > 0) {
      await this.db.user.updateMany({
        where: { id: { in: ids } },
        data: { authVersion: { increment: 1 } },
      });
    }
    return ids;
  }
}
