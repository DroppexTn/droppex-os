import type { UserScope } from '@droppex/api-client';

export interface ScopeShape {
  global: boolean;
  branchIds: string[];
}

/** Périmètre d'un compte (`scopes[]` de l'administration) ramené à la forme de `GET /me` */
export function toScopeShape(scopes: UserScope[]): ScopeShape {
  return {
    global: scopes.some((s) => s.scopeType === 'GLOBAL'),
    branchIds: scopes.filter((s) => s.scopeType === 'BRANCH').map((s) => s.scopeId ?? ''),
  };
}
