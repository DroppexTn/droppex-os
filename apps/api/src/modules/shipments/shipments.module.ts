import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/public/accounts-public.module.js';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { LabelsController } from './api/labels.controller.js';
import { ParcelsController } from './api/parcels.controller.js';
import { LabelCommands } from './application/label.commands.js';
import { LabelQueries } from './application/label.queries.js';
import { MerchantShipperResolver } from './application/merchant-shipper.js';
import { ParcelCommands } from './application/parcel.commands.js';
import { ParcelQueries } from './application/parcel.queries.js';
import { LabelBatchesRepository } from './infrastructure/label-batches.repository.js';
import { ParcelsRepository } from './infrastructure/parcels.repository.js';

/**
 * Module `shipments` (DAT §5, §12) : seule machine à états du colis (règle d'or n° 1). Lot 1
 * (décision n° 110) : création, modification et suppression d'un brouillon EXCR depuis le portail,
 * liste, fiche et frise ; bordereaux (décisions n° 117 à 120) : demande et suivi des lots, le PDF
 * étant préparé par le worker lourd (`shipments-documents.module.ts`). Dépend des façades
 * `accounts` (profil d'expédition) et `geo` (délégations).
 */
@Module({
  imports: [AccountsModule, GeoModule],
  controllers: [ParcelsController, LabelsController],
  providers: [
    ParcelsRepository,
    LabelBatchesRepository,
    MerchantShipperResolver,
    ParcelCommands,
    ParcelQueries,
    LabelCommands,
    LabelQueries,
  ],
})
export class ShipmentsModule {}
