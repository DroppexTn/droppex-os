import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import { Errors } from '../../../core/errors/domain-error.js';
import type { Locale, Prisma, UserStatus } from '../../../generated/prisma/client.js';

const accountUserSelect = {
  id: true,
  audience: true,
  email: true,
  phone: true,
  displayName: true,
  locale: true,
  status: true,
  version: true,
} satisfies Prisma.UserSelect;

export type AccountUserRow = Prisma.UserGetPayload<{ select: typeof accountUserSelect }>;

/** Utilisateurs d'un compte client : périmètre `ACCOUNT` sur ce compte, non supprimés (décision n° 61). */
const ofAccount = (accountId: string): Prisma.UserWhereInput => ({
  audience: 'MERCHANT',
  deletedAt: null,
  scopes: { some: { scopeType: 'ACCOUNT', scopeId: accountId } },
});

/**
 * Accès à la base pour les utilisateurs des comptes clients (audience `MERCHANT`, décisions n° 70 et
 * 71). `identity` ne connaît que l'identifiant du compte : le compte lui-même appartient à `accounts`.
 */
@Injectable()
export class AccountUsersRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  /** Rôle livré par son code (`MARCHAND_LITE`, `PRO_GERANT`), non supprimé */
  findSystemRoleId(code: string): Promise<{ id: string } | null> {
    return this.db.role.findFirst({
      where: { code, isSystem: true, deletedAt: null, accountId: null },
      select: { id: true },
    });
  }

  createOwner(data: {
    accountId: string;
    roleId: string;
    email: string | null;
    phone: string;
    displayName: string;
    passwordHash: string;
    locale: Locale;
    createdBy: string;
  }): Promise<AccountUserRow> {
    const { accountId, roleId, ...user } = data;
    return this.db.user.create({
      data: {
        ...user,
        audience: 'MERCHANT',
        // Pas de 2FA pour les marchands (rôles marchands non sensibles, décision n° 55)
        mfaEnabled: false,
        weakPasswordAllowed: false,
        roles: { create: [{ roleId }] },
        scopes: { create: [{ scopeType: 'ACCOUNT', scopeId: accountId }] },
      },
      select: accountUserSelect,
    });
  }

  /** Propriétaire : titulaire d'un rôle de gérant du compte (`MARCHAND_LITE` ou `PRO_GERANT`) */
  findOwner(accountId: string, ownerRoleCodes: readonly string[]): Promise<AccountUserRow | null> {
    return this.db.user.findFirst({
      where: {
        ...ofAccount(accountId),
        roles: { some: { role: { code: { in: [...ownerRoleCodes] } } } },
      },
      select: accountUserSelect,
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Codes des rôles d'un utilisateur, rôles non supprimés */
  async roleCodes(userId: string): Promise<string[]> {
    const rows = await this.db.userRole.findMany({
      where: { userId, role: { deletedAt: null } },
      select: { role: { select: { code: true } } },
    });
    return rows.flatMap((row) => (row.role.code ? [row.role.code] : []));
  }

  /**
   * Remplace les rôles de gérant (`fromRoleCodes`) d'un utilisateur par `toRoleId` (décision n° 94) :
   * lignes de liaison `user_roles` remplacées, comme `PUT /admin/users/{id}/roles`.
   */
  async replaceOwnerRole(
    userId: string,
    fromRoleCodes: readonly string[],
    toRoleId: string,
  ): Promise<void> {
    await this.db.userRole.deleteMany({
      where: { userId, role: { code: { in: [...fromRoleCodes] } } },
    });
    await this.db.userRole.create({ data: { userId, roleId: toRoleId } });
  }

  findAccountUsers(accountId: string): Promise<AccountUserRow[]> {
    return this.db.user.findMany({ where: ofAccount(accountId), select: accountUserSelect });
  }

  /** Modification conditionnée par `version` ; jetons d'accès émis avant refusés (`auth_version`) */
  async update(
    id: string,
    version: number,
    data: Prisma.UserUncheckedUpdateManyInput,
  ): Promise<void> {
    const { count } = await this.db.user.updateMany({
      where: { id, version },
      data: { ...data, version: { increment: 1 }, authVersion: { increment: 1 } },
    });
    if (count === 0) throw Errors.versionConflict();
  }

  setStatus(id: string, version: number, status: UserStatus): Promise<void> {
    return this.update(id, version, { status });
  }
}
