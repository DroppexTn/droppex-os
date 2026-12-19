/**
 * Catalogue unique des fonctions de droits (DAT §10 « Modèle de droits ») : `module.fonction`.
 * Chaque route demande une fonction d'ici (`@Permission`) ; un test vérifie qu'aucune n'est inventée.
 * Écart au DAT §10 : il devra rejoindre `packages/contracts/permissions` quand ce paquet existera.
 */
export const FEATURES = {
  // Opérations Hub et Agences : matrice DS-08 §1 (DAT §10.1)
  'ops.pickup': 'DS-08 §1 ligne 2.1 : Planification et suivi des ramassages',
  'ops.dock': 'DS-08 §1 ligne 2.2 : Réception quai (EDEP)',
  'ops.dock.rectify': 'DS-08 §1 ligne 2.2 : Rectification de taille (DAT §10)',
  'ops.sorting': 'DS-08 §1 ligne 2.3 : Tri, ensachage et Linehaul',
  'ops.runsheet': 'DS-08 §1 ligne 2.4 : Génération des Runsheets',
  'ops.runsheet.print':
    'DS-08 §1 ligne 2.4 : Impression des Runsheets (« Impression seule », DAT §10.1)',
  'ops.circuits':
    'DS-08 §1 ligne 2.4 et §5.1 : Affectation et matrice des circuits (décision n° 38)',
  'ops.monitoring': 'DS-08 §1 ligne 2.5 : Monitoring live des tournées',
  'ops.debrief.physical': 'DS-08 §1 ligne 2.6 : Débrief étape 1, réception physique',
  'ops.debrief.financial': 'DS-08 §1 ligne 2.7 : Débrief étape 2, encaissement',
  'ops.returns': 'DS-08 §1 ligne 2.8 : Stock dépôt et préparation des retours',
  'ops.tools': 'DAT §8 : outils de correction (AV-03)',
  'ops.linehaul': 'DAT §8 : Linehaul',
  'ops.inventory': 'DAT §8 : inventaire',
  // Référentiel géographique
  'geo.referential':
    'DAT §8 : gouvernorats, délégations, agences (« modification : administrateur »)',
  // Finance, flotte, SAV, RH, accès
  finance: 'DAT §10 : finance',
  'finance.cheques': 'DAT §8 : circuit des chèques',
  'fleet.vehicles': 'DAT §10 : flotte, véhicules (DS-09 §1)',
  'fleet.fuel': 'DAT §10 : flotte, carburant (DS-09 §1)',
  'fleet.fines': 'DAT §10 : flotte, amendes (DS-09 §1)',
  care: 'DAT §10 : SAV (DS-10 §1)',
  'care.modify': 'DAT §10 : SAV, modification (DS-10 §1)',
  'care.cancel': 'DAT §10 : SAV, annulation (DS-10 §1)',
  hr: 'DAT §10 : RH',
  access: 'DAT §10 : Access Management (rôles et comptes, AV-39)',
  accounts: 'DS-07 §6.1 : comptes clients (Access Management, décisions n° 71 et 86)',
  // Portail Pro et Office (étape 5)
  'pro.bank': 'DAT §10 : Pro, Bank (DS-04 §3.1)',
  'pro.liverescue': 'DAT §10 : Pro, Live Rescue (DS-04 §3.1)',
  'pro.team': 'DAT §10 : Pro, équipe (DS-04 §3)',
  'pro.shops': 'DS-04 §3.1 ligne 9 et §10 : Pro, sous-comptes (boutiques) ; DAT §13 `shops`',
  'office.counter': 'DAT §10 : Office, guichet (DS-05 §2.2)',
  'office.cash': 'DAT §10 : Office, caisse (DS-05 §2.2)',
  'office.team': 'DAT §8 : Office, équipe (DS-05 §8)',
  // Portail marchand (DAT §8)
  parcels: 'DAT §8 : expéditions',
  labels: 'DAT §8 : étiquettes ; DS-04 §3.1 ligne 4 : impression des bordereaux (décision n° 120)',
  pickup: 'DAT §8 : demandes de ramassage',
  inbound: 'DAT §8 : flux entrant',
  bank: 'DAT §8 : relevés et virements',
} as const satisfies Record<string, string>;

export type FeatureKey = keyof typeof FEATURES;
export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];
