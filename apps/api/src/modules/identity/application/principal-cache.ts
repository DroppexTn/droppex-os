import { Inject, Injectable } from '@nestjs/common';
import type { PermissionMap } from '../../../core/auth/permission-level.js';
import { RedisService } from '../../../core/redis/redis.service.js';
import type { ScopeContext } from '../../../core/scope/scope.js';
import { SettingsService } from '../../../core/settings/settings.service.js';
import { mergePermissions, effectiveScope } from '../domain/effective-rights.js';
import { IdentityRepository, type UserWithRights } from '../infrastructure/identity.repository.js';
import { IdentitySettings } from './identity.settings.js';

/** Droits et périmètres d'un utilisateur tels que mis en cache (DAT §9 « Cache »). */
export interface CachedRights {
  authVersion: number;
  status: 'ACTIVE' | 'DISABLED';
  audience: 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';
  permissions: PermissionMap;
  scope: ScopeContext;
}

const rightsKey = (userId: string) => `droppex:identity:rights:${userId}`;
const revokedFamilyKey = (familyId: string) => `droppex:identity:revoked-family:${familyId}`;

export function rightsOf(user: UserWithRights): CachedRights {
  return {
    authVersion: user.authVersion,
    status: user.status,
    audience: user.audience,
    permissions: mergePermissions(user.roles.flatMap((ur) => ur.role.permissions)),
    scope: effectiveScope(user.scopes),
  };
}

/**
 * Cache Redis des droits (DAT §9) et liste des sessions révoquées, pour couper un jeton d'accès
 * avant son expiration (déconnexion, vol détecté).
 */
@Injectable()
export class PrincipalCache {
  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
  ) {}

  async rights(userId: string): Promise<CachedRights | null> {
    const cached = await this.redis.client.get(rightsKey(userId));
    if (cached) return JSON.parse(cached) as CachedRights;
    const user = await this.repository.findWithRights(userId);
    if (!user) return null;
    const rights = rightsOf(user);
    const ttl = await this.settings.get(IdentitySettings.principalCacheSeconds);
    await this.redis.client.set(rightsKey(userId), JSON.stringify(rights), 'EX', ttl);
    return rights;
  }

  async invalidate(userId: string): Promise<void> {
    await this.redis.client.del(rightsKey(userId));
  }

  /** Les jetons d'accès de cette famille sont refusés jusqu'à leur expiration naturelle. */
  async markFamiliesRevoked(familyIds: readonly string[]): Promise<void> {
    if (familyIds.length === 0) return;
    const ttl = await this.settings.get(IdentitySettings.accessTokenSeconds);
    const pipeline = this.redis.client.multi();
    for (const familyId of familyIds) pipeline.set(revokedFamilyKey(familyId), '1', 'EX', ttl);
    await pipeline.exec();
  }

  async isFamilyRevoked(familyId: string): Promise<boolean> {
    return (await this.redis.client.exists(revokedFamilyKey(familyId))) === 1;
  }
}
