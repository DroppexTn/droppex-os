import { Controller, Get, Inject, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Permission } from '../../../core/auth/decorators.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { DelegationCommands } from '../application/delegation.commands.js';
import { GovernorateCommands } from '../application/governorate.commands.js';
import { ReferentialQueries } from '../application/referential.queries.js';
import {
  DelegationSchema,
  DelegationSearchQuerySchema,
  GovernorateSchema,
  IdParamSchema,
  ReadableCodeSchema,
  UpdateDelegationBodySchema,
  UpdateGovernorateBodySchema,
  type UpdateDelegationBody,
  type UpdateGovernorateBody,
} from './geo.schemas.js';

/** Gouvernorats et délégations (DS-02 §2.1). Lecture : connecté ; modification : administrateur (DAT §8). */
@ApiTags('geo')
@ApiBearerAuth()
@Controller('geo')
export class GeoController {
  constructor(
    @Inject(ReferentialQueries) private readonly queries: ReferentialQueries,
    @Inject(DelegationCommands) private readonly delegations: DelegationCommands,
    @Inject(GovernorateCommands) private readonly governorateCommands: GovernorateCommands,
  ) {}

  @Get('governorates')
  @ApiOperation({ summary: 'Les 24 gouvernorats et leur nombre de délégations' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(GovernorateSchema)) })
  governorates() {
    return this.queries.governorates();
  }

  @Patch('governorates/:code')
  @Permission('geo.referential', 'APPROVE')
  @ApiOperation({ summary: 'Renommer un gouvernorat (le code ne change pas, décision n° 64)' })
  @ApiOkResponse({ schema: zodToOpenApi(GovernorateSchema) })
  renameGovernorate(
    @Param('code', new ZodValidationPipe(ReadableCodeSchema)) code: string,
    @ZodBody(UpdateGovernorateBodySchema) body: UpdateGovernorateBody,
  ) {
    return this.governorateCommands.rename(code, body);
  }

  @Get('governorates/:code/delegations')
  @ApiOperation({ summary: "Délégations d'un gouvernorat (liste liée au gouvernorat, DS-03 §4)" })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(DelegationSchema)) })
  delegationsOf(@Param('code', new ZodValidationPipe(ReadableCodeSchema)) code: string) {
    return this.queries.delegations(code);
  }

  @Get('delegations')
  @ApiOperation({ summary: 'Recherche de délégations tolérante aux fautes (pg_trgm)' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(DelegationSchema)) })
  search(
    @ZodQuery(DelegationSearchQuerySchema)
    query: z.infer<typeof DelegationSearchQuerySchema>,
  ) {
    return this.queries.searchDelegations(query.q, query.governorateCode);
  }

  @Patch('delegations/:id')
  @Permission('geo.referential', 'APPROVE')
  @ApiOperation({
    summary:
      'Délégation : nom et centre (décisions n° 64 et 65 ; le circuit se choisit depuis le circuit)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(DelegationSchema) })
  updateDelegation(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(UpdateDelegationBodySchema) body: UpdateDelegationBody,
  ) {
    return this.delegations.update(id, body);
  }
}
