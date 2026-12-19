import type { PermissionLevel } from '../../../core/auth/permission-level.js';
import type { RoleScopeKind } from '../domain/role-scope.js';
import { FEATURE_KEYS, type FeatureKey } from './permissions.js';

export type Audience = 'STAFF' | 'DRIVER' | 'MERCHANT' | 'OFFICE';

export interface SystemRole {
  code: string;
  name: string;
  audience: Audience;
  /** Rôle sensible : 2FA proposée à la création d’un compte (DAT §10 « Authentification », décision n° 55) */
  mfaRequired: boolean;
  /** Périmètre indiqué par le DAT §10, gardé pour les rôles marchands et Office (périmètre compte, plus tard) */
  defaultScope: string;
  /**
   * Périmètre imposé aux comptes du personnel et des livreurs (décision n° 59, catalogue validé le
   * 10/12/2026) ; null pour les marchands et Offices
   */
  scopeKind: RoleScopeKind | null;
  permissions: Partial<Record<FeatureKey, PermissionLevel>>;
}

/**
 * Matrice Opérations Hub et Agences : DS-08 §1, transcrite par le DAT §10.1
 * (« Complet » et « Édition & Forçage » = APPROVE ; « Impression seule » = `ops.runsheet.print`).
 * `ops.runsheet.print` : Chef Dépôt (« Complet ») et Agent Dispatch (« génère et imprime les Runsheets »,
 * DS-08 §1) ; le Caissier est en « Lecture seule ». `ops.circuits` : décision n° 38.
 */
const OPS_MATRIX: Record<
  'CHEF_DEPOT' | 'MAGASINIER' | 'AGENT_DISPATCH' | 'CAISSIER_AGENCE',
  SystemRole['permissions']
> = {
  CHEF_DEPOT: {
    'ops.pickup': 'APPROVE',
    'ops.dock': 'APPROVE',
    'ops.sorting': 'APPROVE',
    'ops.runsheet': 'APPROVE',
    'ops.runsheet.print': 'APPROVE',
    'ops.circuits': 'APPROVE',
    'ops.monitoring': 'APPROVE',
    'ops.debrief.physical': 'APPROVE',
    'ops.debrief.financial': 'APPROVE',
    'ops.returns': 'APPROVE',
  },
  MAGASINIER: {
    'ops.pickup': 'READ',
    'ops.dock': 'WRITE',
    'ops.sorting': 'WRITE',
    'ops.runsheet.print': 'WRITE',
    'ops.circuits': 'READ',
    'ops.debrief.physical': 'WRITE',
    'ops.returns': 'WRITE',
  },
  AGENT_DISPATCH: {
    'ops.pickup': 'WRITE',
    'ops.dock': 'READ',
    'ops.sorting': 'READ',
    'ops.runsheet': 'WRITE',
    'ops.runsheet.print': 'WRITE',
    'ops.circuits': 'WRITE',
    'ops.monitoring': 'WRITE',
    'ops.debrief.physical': 'READ',
    'ops.returns': 'READ',
  },
  CAISSIER_AGENCE: {
    'ops.runsheet': 'READ',
    'ops.circuits': 'READ',
    'ops.monitoring': 'READ',
    'ops.debrief.physical': 'READ',
    'ops.debrief.financial': 'WRITE',
  },
};

const allApprove = Object.fromEntries(
  FEATURE_KEYS.map((key) => [key, 'APPROVE']),
) as SystemRole['permissions'];

/**
 * Rôles livrés au démarrage (DAT §10 « Rôles livrés au démarrage »). Seules les matrices déjà
 * transcrites sont chargées : les autres rôles existent **sans droit** tant que leur matrice
 * (Pro §5.2, Flotte §12.1, SAV §13.1, Finance, RH…) n'est pas relue. Rien n'est inventé.
 * Rôles Pro : seule la ligne 9 « Sous-comptes » de DS-04 §3.1 est transcrite (`pro.shops`, décision n° 104).
 */
export const SYSTEM_ROLES: readonly SystemRole[] = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin / Direction',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: allApprove,
  },
  {
    code: 'CHEF_DEPOT',
    name: 'Chef Dépôt',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'BRANCH',
    scopeKind: 'SINGLE_BRANCH',
    permissions: OPS_MATRIX.CHEF_DEPOT,
  },
  {
    code: 'MAGASINIER',
    name: 'Magasinier / Agent de quai',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'BRANCH',
    scopeKind: 'SINGLE_BRANCH',
    permissions: OPS_MATRIX.MAGASINIER,
  },
  {
    code: 'AGENT_DISPATCH',
    name: 'Agent Dispatch',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'BRANCH',
    scopeKind: 'SINGLE_BRANCH',
    permissions: OPS_MATRIX.AGENT_DISPATCH,
  },
  {
    code: 'CAISSIER_AGENCE',
    name: "Caissier d'agence",
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'BRANCH',
    scopeKind: 'SINGLE_BRANCH',
    permissions: OPS_MATRIX.CAISSIER_AGENCE,
  },
  {
    code: 'CAISSIER_GENERAL',
    name: 'Caissier général (siège)',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'FINANCE',
    name: 'Finance / Comptabilité siège',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'GESTIONNAIRE_PARC',
    name: 'Gestionnaire Parc',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'SUPERVISEUR_SAV',
    name: 'Superviseur SAV',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'AGENT_SAV',
    name: 'Agent SAV',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'COMMERCIAL',
    name: 'Commercial',
    audience: 'STAFF',
    mfaRequired: false,
    defaultScope: 'PORTEFEUILLE',
    scopeKind: 'MULTI_BRANCH',
    // Décisions n° 71, 85 et 86 : comptes clients de ses agences, Édition
    permissions: { accounts: 'WRITE' },
  },
  {
    code: 'DIRECTEUR_COMMERCIAL',
    name: 'Directeur Commercial',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'PORTEFEUILLE',
    scopeKind: 'GLOBAL',
    // Décisions n° 71 et 86 : tous les comptes clients, Validation
    permissions: { accounts: 'APPROVE' },
  },
  {
    code: 'RH',
    name: 'RH / DRH',
    audience: 'STAFF',
    mfaRequired: true,
    defaultScope: 'GLOBAL',
    scopeKind: 'GLOBAL',
    permissions: {},
  },
  {
    code: 'CHAUFFEUR_LINEHAUL',
    name: 'Chauffeur Linehaul',
    audience: 'DRIVER',
    mfaRequired: false,
    defaultScope: 'NAVETTES',
    scopeKind: 'SINGLE_BRANCH',
    permissions: {},
  },
  {
    code: 'LIVREUR',
    name: 'Livreur (Contractuel, Sous-Traitant, Extra)',
    audience: 'DRIVER',
    mfaRequired: false,
    defaultScope: 'BRANCH',
    scopeKind: 'SINGLE_BRANCH',
    permissions: {},
  },
  {
    code: 'MARCHAND_LITE',
    name: 'Marchand Lite',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'ACCOUNT',
    scopeKind: null,
    // DS-03 §4 et §5 : propriétaire unique du compte Lite, complet sur ses colis (décision n° 114)
    // et l'impression de ses bordereaux (DS-03 §5.1, décision n° 120)
    permissions: { parcels: 'APPROVE', labels: 'APPROVE' },
  },
  {
    code: 'PRO_GERANT',
    name: 'Gérant (Pro)',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'ACCOUNT',
    scopeKind: null,
    // DS-04 §3.1 ligne 9 « Complet » : crée, modifie et supprime les boutiques (décision n° 104) ;
    // DS-04 §3 : seul le gérant gère son équipe (décision n° 106) ; ligne 4 « Complet » (n° 120)
    permissions: {
      'pro.shops': 'WRITE',
      'pro.team': 'APPROVE',
      parcels: 'APPROVE',
      labels: 'APPROVE',
    },
  },
  {
    code: 'PRO_CONFIRMATEUR',
    name: 'Confirmateur (Pro)',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'ACCOUNT',
    scopeKind: null,
    // DS-04 §3.1 lignes 3 (création : Édition, décision n° 114), 4 (impression : lecture seule,
    // décision n° 120) et 9 (« Selon affectation »)
    permissions: { 'pro.shops': 'READ', parcels: 'WRITE', labels: 'READ' },
  },
  {
    code: 'PRO_MAGASINIER',
    name: 'Magasinier (Pro)',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'WAREHOUSE',
    scopeKind: null,
    // DS-04 §3.1 lignes 3 (création : lecture, décision n° 114), 4 (impression : « Édition & Scan »,
    // décision n° 120) et 9 « Selon entrepôt » (§10.2 plus tard)
    permissions: { 'pro.shops': 'READ', parcels: 'READ', labels: 'WRITE' },
  },
  {
    code: 'PRO_AGENT_SAV',
    name: 'Agent SAV (Pro)',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'ACCOUNT',
    scopeKind: null,
    // DS-04 §3.1 lignes 3 (création : lecture, décision n° 114), 4 (impression : lecture seule,
    // décision n° 120) et 9 « Selon affectation »
    permissions: { 'pro.shops': 'READ', parcels: 'READ', labels: 'READ' },
  },
  {
    code: 'PRO_COMPTABLE',
    name: 'Comptable (Pro)',
    audience: 'MERCHANT',
    mfaRequired: false,
    defaultScope: 'ACCOUNT',
    scopeKind: null,
    // DS-04 §3.1 ligne 9 « Toutes boutiques » : lecture
    permissions: { 'pro.shops': 'READ' },
  },
  {
    code: 'OFFICE_GERANT',
    name: "Gérant d'Office",
    audience: 'OFFICE',
    mfaRequired: false,
    defaultScope: 'OFFICE',
    scopeKind: null,
    permissions: {},
  },
  {
    code: 'OFFICE_AGENT',
    name: 'Agent de guichet',
    audience: 'OFFICE',
    mfaRequired: false,
    defaultScope: 'OFFICE',
    scopeKind: null,
    permissions: {},
  },
];
