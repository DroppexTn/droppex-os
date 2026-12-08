/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Adresse de l'API (http://localhost:3000 en développement) */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
