import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ClsService } from 'nestjs-cls';
import { Errors } from '../errors/domain-error.js';
import { CONTEXT_KEYS } from '../request-context/request-context.js';
import { IS_PUBLIC, REQUIRED_PERMISSION, type RequiredPermission } from './decorators.js';
import { satisfies } from './permission-level.js';
import { PRINCIPAL_RESOLVER, type Principal, type PrincipalResolver } from './principal.js';
import { TokenService } from './token.service.js';

/** Extrait le jeton de l'en-tête `Authorization: Bearer …`. */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Garde global (DAT §6, §10) : identité (jeton d'accès), puis droit exigé par `@Permission`.
 * Toute route est protégée sauf `@Public()`. Les contrôles HTTP seulement : Socket.IO a son authentificateur.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(PRINCIPAL_RESOLVER) private readonly resolver: PrincipalResolver,
    @Inject(ClsService) private readonly cls: ClsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const token = bearerToken(request.headers.authorization);
    const claims = token ? await this.tokens.verifyAccess(token) : null;
    const principal = claims ? await this.resolver.resolve(claims) : null;
    if (!principal) throw Errors.unauthenticated();

    request.principal = principal;
    if (this.cls.isActive()) this.cls.set(CONTEXT_KEYS.principal, principal);

    const required = this.reflector.getAllAndOverride<RequiredPermission | undefined>(
      REQUIRED_PERMISSION,
      targets,
    );
    if (required && !satisfies(principal.permissions[required.feature], required.level)) {
      throw Errors.forbidden();
    }
    return true;
  }
}
