/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Adresse de l'API (http://localhost:3000 en développement) */
  readonly VITE_API_URL?: string;
  /** Adresse du portail des clients (http://localhost:5173 en développement) */
  readonly VITE_PORTAL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
