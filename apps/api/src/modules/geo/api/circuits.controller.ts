import { Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { CircuitCommands } from '../application/circuit.commands.js';
import {
  CircuitDelegationSchema,
  CircuitListQuerySchema,
  CircuitSchema,
  CreateCircuitBodySchema,
  IdParamSchema,
  SetCircuitDelegationsBodySchema,
  SetOpenDaysBodySchema,
  UpdateCircuitBodySchema,
  VersionQuerySchema,
  type CreateCircuitBody,
  type SetCircuitDelegationsBody,
  type SetOpenDaysBody,
  type UpdateCircuitBody,
  type VersionQuery,
} from './geo.schemas.js';

/**
 * Circuits d'une agence (DS-08 §5.1). Droits : fonction `ops.circuits` (ligne 2.4 de la matrice Ops,
 * DS-08 §1 ; décision n° 38) : READ pour lire, WRITE pour créer et modifier (Agent Dispatch
 * « Création & Édition »), APPROVE pour supprimer (Chef Dépôt « Complet », décision n° 69). Périmètre : agence.
 * Les délégations se rattachent depuis le circuit, seul lien vers l'agence (décision n° 65).
 */
@ApiTags('geo')
@ApiBearerAuth()
@Controller('circuits')
export class CircuitsController {
  constructor(@Inject(CircuitCommands) private readonly circuits: CircuitCommands) {}

  @Get()
  @Permission('ops.circuits', 'READ')
  @ApiOperation({ summary: 'Circuits des agences du périmètre (404 si agence hors périmètre)' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(CircuitSchema)) })
  list(
    @ZodQuery(CircuitListQuerySchema)
    query: z.infer<typeof CircuitListQuerySchema>,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.list(user.scope, query.branchId);
  }

  @Get(':id')
  @Permission('ops.circuits', 'READ')
  @ApiOkResponse({ schema: zodToOpenApi(CircuitSchema) })
  get(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.get(user.scope, id);
  }

  @Post()
  @Permission('ops.circuits', 'WRITE')
  @ApiOkResponse({ schema: zodToOpenApi(CircuitSchema) })
  create(
    @ZodBody(CreateCircuitBodySchema) body: CreateCircuitBody,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.create(user.scope, body, user.userId);
  }

  @Patch(':id')
  @Permission('ops.circuits', 'WRITE')
  @ApiOkResponse({ schema: zodToOpenApi(CircuitSchema) })
  update(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(UpdateCircuitBodySchema) body: UpdateCircuitBody,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.update(user.scope, id, body);
  }

  @Put(':id/open-days')
  @Permission('ops.circuits', 'WRITE')
  @ApiOperation({ summary: 'Jours de passage du circuit (DS-02 §2.1), jours ISO 1 à 7' })
  @ApiOkResponse({ schema: zodToOpenApi(CircuitSchema) })
  setOpenDays(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(SetOpenDaysBodySchema) body: SetOpenDaysBody,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.setOpenDays(user.scope, id, body);
  }

  @Get(':id/delegations')
  @Permission('ops.circuits', 'READ')
  @ApiOperation({ summary: 'Délégations du circuit (DS-08 §5.1)' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(CircuitDelegationSchema)) })
  delegations(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.listDelegations(user.scope, id);
  }

  @Put(':id/delegations')
  @Permission('ops.circuits', 'WRITE')
  @ApiOperation({
    summary:
      'Délégations du circuit, liste complète : ajout, retrait, déplacement depuis un autre circuit du périmètre (décision n° 65)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(CircuitSchema) })
  setDelegations(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(SetCircuitDelegationsBodySchema) body: SetCircuitDelegationsBody,
    @CurrentUser() user: Principal,
  ) {
    return this.circuits.setDelegations(user.scope, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('ops.circuits', 'APPROVE')
  @ApiOperation({
    summary:
      'Supprimer le circuit ; ses délégations sont détachées, son code libéré (décision n° 69)',
  })
  @ApiNoContentResponse({ description: 'Circuit supprimé' })
  async delete(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    await this.circuits.delete(user.scope, id, query.version);
  }
}
