/**
 * Module Nest à importer par un autre module pour recevoir `IdentityFacade` (DAT §6 : un module n'en
 * importe un autre que par son dossier `public/`), comme `geo-public.module.ts`.
 */
export { IdentityModule } from '../identity.module.js';
