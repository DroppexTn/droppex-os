// Adresses et comptes des tests de bout en bout (DAT §19 « Parcours web »).
// Environnement à part : base `<base>_e2e`, base Redis n° 2, API, back-office et portail sur d'autres
// ports que le développement. Les données de développement ne sont jamais touchées.

export const API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 5184);
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;
/** Portail des clients construit et servi à part (projets `portal-*`) */
export const PORTAL_PORT = Number(process.env.E2E_PORTAL_PORT ?? 5183);
export const PORTAL_URL = `http://localhost:${PORTAL_PORT}`;
/** Boîte e-mail de développement (Mailpit, `pnpm infra:up`) : codes de connexion */
export const MAILPIT_URL = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
/** Base Redis des tests : séparée du développement (caches, compteurs, files) */
export const E2E_REDIS_DB = 2;

/** Mot de passe des comptes créés pour les tests (politique respectée) */
export const E2E_PASSWORD = 'Quai-Sousse-Tri-2026!';

/** Tailles d'écran vérifiées (guide UI/UX §5.2 et §13 : 375, 768 et 1440 px) */
export const VIEWPORTS = ['desktop', 'tablet', 'mobile'] as const;
export type ViewportName = (typeof VIEWPORTS)[number];

export interface Account {
  identifier: string;
  password: string;
  name: string;
}

export const ACCOUNTS = {
  /** Super Admin sans double authentification, créé pour les tests */
  admin: { identifier: 'e2e-admin@droppex.test', password: E2E_PASSWORD, name: 'Admin E2E' },
  /** Chef Dépôt (hub SOUSSE) sans double authentification, créé pour les tests */
  chefDepot: {
    identifier: 'e2e-chef-depot@droppex.test',
    password: E2E_PASSWORD,
    name: 'Chef Dépôt',
  },
  /** Commercial (hub SOUSSE) sans double authentification, créé pour les tests : `accounts` Édition (n° 86) */
  commercial: {
    identifier: 'e2e-commercial@droppex.test',
    password: E2E_PASSWORD,
    name: 'Commercial',
  },
  /** Livreur (hub SOUSSE), créé pour les tests : refusé par le back-office (décision n° 52) */
  driver: { identifier: 'e2e-livreur@droppex.test', password: E2E_PASSWORD, name: 'Livreur' },
} satisfies Record<string, Account>;

/** Compte avec double authentification, un par taille d'écran (les codes ne se mélangent pas) */
export const mfaAccount = (viewport: string): Account => ({
  identifier: `e2e-mfa-${viewport}@droppex.test`,
  password: E2E_PASSWORD,
  name: `Code ${viewport}`,
});

/** Compte qui change sa langue et son mot de passe, un par taille d'écran */
export const selfServiceAccount = (viewport: string): Account => ({
  identifier: `e2e-self-${viewport}@droppex.test`,
  password: E2E_PASSWORD,
  name: `Agent ${viewport}`,
});

/** Compte qui active le verrouillage de l'écran (décision n° 101), un par taille d'écran */
export const screenLockAccount = (viewport: string): Account => ({
  identifier: `e2e-lock-${viewport}@droppex.test`,
  password: E2E_PASSWORD,
  name: `Verrou ${viewport}`,
});
