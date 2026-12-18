// Noms lisibles des formats de l'API. Orval nomme les schémas d'après l'opération
// (`AdminUsersGet200`) car l'API ne déclare pas de composants partagés (apps/api/CLAUDE.md).
import { AccountsCreateBodySocialLinksItemNetwork } from './generated/model';
import type {
  TeamCreateBody,
  TeamList200Item,
  TeamRoles200Item,
  TeamSetAccessBody,
  TeamUpdateBody,
  AccountsSalesReps200Item,
  SubAccountsCreateBody,
  AccountsSubAccountsList200Item,
  SubAccountsUpdateBody,
  AccountsCreateBody as AccountsCreateBodyModel,
  AccountsDefaults200,
  AccountsGet200,
  AccountsGet200DocumentsItem,
  AccountsGet200PickupAddressesItem,
  AccountsList200,
  AccountsList200ItemsItem,
  AccountsListParams,
  AccountsUpdateBody as AccountsUpdateBodyModel,
  AdminRolesCatalogue200,
  AdminRolesCatalogue200FeaturesItem,
  AdminRolesGet200,
  AdminUsersGet200,
  AdminUsersGet200ScopesItem,
  AdminUsersList200,
  AdminUsersListParams,
  AuthProfile200,
  AuthProfile200Account,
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
/** Compte client d'un marchand dans `GET /me` : raison sociale et offre (`null` pour le personnel) */
export type MeClientAccount = NonNullable<AuthProfile200Account>;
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

/** Compte client (expéditeur) géré par `/accounts` (DS-07 §6.1) */
export type Account = AccountsGet200;
export type AccountSummary = AccountsList200ItemsItem;
export type AccountPage = AccountsList200;
export type AccountFilters = AccountsListParams;
export type AccountStatus = Account['status'];
export type AccountOffer = Account['offer'];
export type FiscalType = Account['fiscalType'];
export type ClientType = Account['clientType'];
export type BillingMode = Account['billingMode'];
export type PayoutMethod = Account['payoutMethod'];
/** Réseau d'un lien du compte, choisi dans la liste (décision n° 92) */
export type SocialNetwork = Account['socialLinks'][number]['network'];
/** Réseaux dans l'ordre de l'API (décision n° 92) */
export const SOCIAL_NETWORKS = Object.values(
  AccountsCreateBodySocialLinksItemNetwork,
) as readonly SocialNetwork[];
/** Commercial responsable possible d'un compte, avec ses agences (décision n° 93) */
export type SalesRep = AccountsSalesReps200Item;
/** Valeurs proposées à la création d'un compte (`GET /accounts/defaults`, décision n° 92) */
export type AccountDefaults = AccountsDefaults200;
/** Image ou PDF d'une pièce légale (décision n° 88) */
export type AccountDocument = AccountsGet200DocumentsItem;
export type DocumentKind = AccountDocument['kind'];
export type PickupAddress = AccountsGet200PickupAddressesItem;
/** Corps de `POST /accounts` et de `PATCH /accounts/{id}` */
export type AccountsCreateBody = AccountsCreateBodyModel;
export type AccountsUpdateBody = AccountsUpdateBodyModel;

/** Boutique (sous-compte) d'un compte Pro Sender : nom commercial et logo (DS-04 §10, décision n° 104) */
export type SubAccount = AccountsSubAccountsList200Item;
/** Corps de `POST /sub-accounts` (le gérant, depuis le portail ; personnel en lecture seule, décision n° 108) */
export type SubAccountBody = SubAccountsCreateBody;
/** Corps de `PATCH /sub-accounts/{id}` : champs changés et `version` ; `logoFileId: null` retire le logo */
export type SubAccountUpdateBody = SubAccountsUpdateBody;

/** Membre de l'équipe d'un compte client : propriétaire ou collaborateur (DS-04 §3, décision n° 106) */
export type TeamMember = TeamList200Item;
export type TeamMemberStatus = TeamMember['status'];
/** Profil attribuable à un collaborateur (DS-04 §3.1) ; `assignable` : affectable à des boutiques (ligne 9) */
export type TeamRole = TeamRoles200Item;
/** Corps de `POST /team/users` */
export type TeamMemberBody = TeamCreateBody;
/** Corps de `PATCH /team/users/{id}` : champs changés et `version` */
export type TeamMemberUpdateBody = TeamUpdateBody;
/** Corps de `PUT /team/users/{id}/access` : profil et boutiques affectées */
export type TeamAccessBody = TeamSetAccessBody;
