/** Adresse de l'API : `VITE_API_URL` (fichier `.env` de l'application, voir `.env.example`), figée à la construction. */
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * Adresse du portail des clients : `VITE_PORTAL_URL`, figée à la construction. Citée dans le
 * message d'accès copié d'un compte client (décision n° 70) ; l'e-mail utilise `PORTAL_URL` de l'API.
 */
export const PORTAL_URL = (import.meta.env.VITE_PORTAL_URL || 'http://localhost:5173').replace(
  /\/+$/,
  '',
);
