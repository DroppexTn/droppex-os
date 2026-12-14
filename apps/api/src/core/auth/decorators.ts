import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { RequiredLevel } from './permission-level.js';
import type { Principal } from './principal.js';

export const IS_PUBLIC = 'droppex:isPublic';
export const REQUIRED_PERMISSION = 'droppex:requiredPermission';

export interface RequiredPermission {
  feature: string;
  level: RequiredLevel;
}

/** Fonctions demandées par les routes : le test du catalogue vérifie que chacune existe. */
export const declaredPermissions = new Set<string>();

/** Route sans authentification (connexion, renouvellement, santé). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Droit exigé (DAT §10, premier point de contrôle) : fonction `module.fonction` et niveau minimal.
 * Sans le droit : 403. Une route sans `@Permission` ni `@Public` demande seulement d'être connecté.
 */
export const Permission = (feature: string, level: RequiredLevel) => {
  declaredPermissions.add(feature);
  return SetMetadata(REQUIRED_PERMISSION, { feature, level } satisfies RequiredPermission);
};

/** L'utilisateur authentifié de la requête. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): Principal =>
    (context.switchToHttp().getRequest<Request>() as Request & { principal: Principal }).principal,
);
