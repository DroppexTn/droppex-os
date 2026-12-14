import { Inject, Injectable } from '@nestjs/common';
import {
  TransactionHost,
  type PrismaTransactionHost,
} from '../../../core/database/transactions.js';
import type { Locale, Prisma } from '../../../generated/prisma/client.js';
import type { LoginIdentifier } from '../domain/identifiers.js';

const withRights = {
  // Un rôle supprimé ne donne plus aucun droit (décision n° 67)
  roles: {
    where: { role: { deletedAt: null } },
    include: { role: { include: { permissions: true } } },
  },
  scopes: true,
} satisfies Prisma.UserInclude;

export type UserWithRights = Prisma.UserGetPayload<{ include: typeof withRights }>;

/** Seul accès à la base du module `identity` (DAT §6 « infrastructure »). */
@Injectable()
export class IdentityRepository {
  constructor(@Inject(TransactionHost) private readonly txHost: PrismaTransactionHost) {}

  private get db() {
    return this.txHost.tx;
  }

  findByIdentifier(identifier: LoginIdentifier): Promise<UserWithRights | null> {
    return this.db.user.findUnique({
      where:
        identifier.kind === 'email' ? { email: identifier.value } : { phone: identifier.value },
      include: withRights,
    });
  }

  findWithRights(userId: string): Promise<UserWithRights | null> {
    return this.db.user.findUnique({ where: { id: userId }, include: withRights });
  }

  /**
   * Personnel actif, non supprimé, dont un rôle non supprimé donne `featureKey` à l'un de ces
   * niveaux ; droits et périmètres inclus pour le calcul effectif.
   */
  findStaffGranted(
    featureKey: string,
    levels: readonly ('READ' | 'WRITE' | 'APPROVE')[],
  ): Promise<UserWithRights[]> {
    return this.db.user.findMany({
      where: {
        audience: 'STAFF',
        status: 'ACTIVE',
        deletedAt: null,
        roles: {
          some: {
            role: {
              deletedAt: null,
              permissions: { some: { featureKey, level: { in: [...levels] } } },
            },
          },
        },
      },
      include: withRights,
      orderBy: { displayName: 'asc' },
    });
  }

  /** Noms d'affichage des utilisateurs non supprimés parmi `ids` */
  findDisplayNames(ids: readonly string[]) {
    return this.db.user.findMany({
      where: { id: { in: [...ids] }, deletedAt: null },
      select: { id: true, displayName: true },
    });
  }

  /** Personnel non supprimé dont le nom d'affichage contient `q` : identifiants seuls, bornés */
  findStaffIdsByName(q: string, limit: number) {
    return this.db.user.findMany({
      where: {
        audience: 'STAFF',
        deletedAt: null,
        displayName: { contains: q, mode: 'insensitive' },
      },
      select: { id: true },
      take: limit,
    });
  }

  markLoggedIn(userId: string, at: Date) {
    return this.db.user.update({ where: { id: userId }, data: { lastLoginAt: at } });
  }

  updateLocale(userId: string, locale: Locale) {
    return this.db.user.update({ where: { id: userId }, data: { locale } });
  }

  /** Nouveau mot de passe : version d'autorisation incrémentée (jetons d'accès émis avant refusés). */
  updatePassword(userId: string, passwordHash: string, at: Date) {
    return this.db.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        passwordChangedAt: at,
        authVersion: { increment: 1 },
        version: { increment: 1 },
      },
    });
  }

  /** Coupe le compte : statut, version d'autorisation (jetons d'accès invalides), sessions révoquées. */
  async disableUser(userId: string, at: Date): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { status: 'DISABLED', authVersion: { increment: 1 }, version: { increment: 1 } },
    });
    await this.revokeAllSessions(userId, at);
  }

  // Sessions (une ligne par jeton de renouvellement, regroupées par famille)

  createSession(data: Prisma.SessionUncheckedCreateInput) {
    return this.db.session.create({ data });
  }

  findSessionByHash(refreshHash: string) {
    return this.db.session.findUnique({ where: { refreshHash } });
  }

  /** Marque le jeton comme échangé ; 0 ligne = déjà échangé par une requête concurrente. */
  async markRotated(sessionId: string, at: Date): Promise<boolean> {
    const { count } = await this.db.session.updateMany({
      where: { id: sessionId, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: at },
    });
    return count === 1;
  }

  revokeFamily(familyId: string, at: Date) {
    return this.db.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  revokeAllSessions(userId: string, at: Date) {
    return this.db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
  }

  /** Familles encore actives d'un utilisateur (pour couper aussi leurs jetons d'accès). */
  async activeFamilies(userId: string): Promise<string[]> {
    const rows = await this.db.session.findMany({
      where: { userId, revokedAt: null },
      select: { familyId: true },
      distinct: ['familyId'],
    });
    return rows.map((r) => r.familyId);
  }
}
