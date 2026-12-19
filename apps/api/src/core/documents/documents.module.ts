import { Module } from '@nestjs/common';
import { ChromiumService } from './chromium.service.js';

/**
 * Service de documents PDF (DAT §5 « platform documents », §4) : rendu par Chromium. À importer
 * seulement par les modules de traitement de la file `documents` (worker lourd), jamais par l'API.
 */
@Module({ providers: [ChromiumService], exports: [ChromiumService] })
export class DocumentsModule {}
