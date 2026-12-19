import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/public/accounts-public.module.js';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { ParcelsController } from './api/parcels.controller.js';
import { MerchantShipperResolver } from './application/merchant-shipper.js';
import { ParcelCommands } from './application/parcel.commands.js';
import { ParcelQueries } from './application/parcel.queries.js';
import { ParcelsRepository } from './infrastructure/parcels.repository.js';

/**
 * Module `shipments` (DAT §5, §12) : seule machine à états du colis (règle d'or n° 1). Lot 1
 * (décision n° 110) : création, modification et suppression d'un brouillon EXCR depuis le portail,
 * liste, fiche et frise. Dépend des façades `accounts` (profil d'expédition) et `geo` (délégations).
 */
@Module({
  imports: [AccountsModule, GeoModule],
  controllers: [ParcelsController],
  providers: [ParcelsRepository, MerchantShipperResolver, ParcelCommands, ParcelQueries],
})
export class ShipmentsModule {}
