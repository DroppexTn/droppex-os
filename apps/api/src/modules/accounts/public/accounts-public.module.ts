/**
 * Module Nest à importer par un autre module pour recevoir `AccountsFacade` (DAT §6 : un module
 * n'en importe un autre que par son dossier `public/`). `AccountsModule` n'exporte que sa façade.
 */
export { AccountsModule } from '../accounts.module.js';
