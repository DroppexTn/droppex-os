/**
 * Module Nest à importer par un autre module pour recevoir `GeoFacade` (DAT §6 : un module n'en
 * importe un autre que par son dossier `public/`). `GeoModule` n'exporte que sa façade.
 */
export { GeoModule } from '../geo.module.js';
