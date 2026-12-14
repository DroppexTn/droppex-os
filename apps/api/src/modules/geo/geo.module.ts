import { Module } from '@nestjs/common';
import { BranchesController } from './api/branches.controller.js';
import { CircuitsController } from './api/circuits.controller.js';
import { GeoController } from './api/geo.controller.js';
import { BranchCommands } from './application/branch.commands.js';
import { CircuitCommands } from './application/circuit.commands.js';
import { DelegationCommands } from './application/delegation.commands.js';
import { GeoCache } from './application/geo-cache.js';
import { GovernorateCommands } from './application/governorate.commands.js';
import { ReferentialQueries } from './application/referential.queries.js';
import { GeoRepository } from './infrastructure/geo.repository.js';
import { GeoFacade } from './public/geo.facade.js';

/** Référentiel géographique (DAT §5 `geo`). Exporte seulement sa façade. */
@Module({
  controllers: [GeoController, BranchesController, CircuitsController],
  providers: [
    GeoRepository,
    GeoCache,
    ReferentialQueries,
    BranchCommands,
    DelegationCommands,
    GovernorateCommands,
    CircuitCommands,
    GeoFacade,
  ],
  exports: [GeoFacade],
})
export class GeoModule {}
