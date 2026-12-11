// Noms lisibles des formats de l'API. Orval nomme les schémas d'après l'opération
// (`AdminUsersGet200`) car l'API ne déclare pas de composants partagés (apps/api/CLAUDE.md).
import type {
  AdminRolesCatalogue200,
  AdminRolesCatalogue200FeaturesItem,
  AdminRolesGet200,
  AdminUsersGet200,
  AdminUsersGet200ScopesItem,
  AdminUsersList200,
  AdminUsersListParams,
  AuthProfile200,
  AuthProfile200Scope,
  AuthSignIn200,
  BranchesGet200,
  CircuitsDelegations200Item,
  CircuitsGet200,
  CircuitsListParams,
  GeoDelegationsOf200Item,
  GeoGovernorates200Item,
  GeoSearch200Item,
  HealthCheck200,
} from './generated/model';

/** Utilisateur connecté (`GET /me`) */
export type Me = AuthProfile200;
export type MeScope = AuthProfile200Scope;
export type Audience = Me['audience'];
export type Locale = Me['locale'];
/** Niveaux de droit, du plus faible au plus fort (DAT §10) */
export const PERMISSION_LEVELS = ['HIDDEN', 'READ', 'WRITE', 'APPROVE'] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];
/** Droits effectifs : fonction → niveau ; une fonction absente vaut HIDDEN */
export type PermissionMap = Record<string, PermissionLevel>;

export type LoginResult = AuthSignIn200;

/** Compte géré par `/admin/users` (décision n° 50) */
export type AdminUser = AdminUsersGet200;
export type AdminUserPage = AdminUsersList200;
export type AdminUserFilters = AdminUsersListParams;
export type UserStatus = AdminUser['status'];
export type UserScope = AdminUsersGet200ScopesItem;
export type ScopeType = UserScope['scopeType'];

export type Role = AdminRolesGet200;
export type PermissionCatalogue = AdminRolesCatalogue200;
export type PermissionFeature = AdminRolesCatalogue200FeaturesItem;

export type Governorate = GeoGovernorates200Item;
export type Delegation = GeoDelegationsOf200Item;
/** Délégation trouvée par la recherche ; agence déduite de son circuit (décision n° 65) */
export type DelegationSearchResult = GeoSearch200Item;
export type Branch = BranchesGet200;
export type BranchKind = Branch['kind'];
export type Circuit = CircuitsGet200;
export type CircuitZone = Circuit['zone'];
export type CircuitFilters = CircuitsListParams;
/** Délégation d'un circuit (fiche du circuit, décision n° 65) */
export type CircuitDelegation = CircuitsDelegations200Item;

export type HealthReport = HealthCheck200;
