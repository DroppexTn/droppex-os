import { Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post } from '@nestjs/common';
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
import { BranchCommands } from '../application/branch.commands.js';
import { ReferentialQueries } from '../application/referential.queries.js';
import {
  BranchSchema,
  CreateBranchBodySchema,
  IdParamSchema,
  UpdateBranchBodySchema,
  VersionQuerySchema,
  type CreateBranchBody,
  type UpdateBranchBody,
  type VersionQuery,
} from './geo.schemas.js';

/**
 * Hub et agences (DAT §7). Lecture : connecté ; modification et suppression douce : administrateur
 * (DAT §8, décision n° 68).
 */
@ApiTags('geo')
@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(
    @Inject(ReferentialQueries) private readonly queries: ReferentialQueries,
    @Inject(BranchCommands) private readonly commands: BranchCommands,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Hub et agences actifs' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(BranchSchema)) })
  list() {
    return this.queries.branches();
  }

  @Get(':id')
  @ApiOkResponse({ schema: zodToOpenApi(BranchSchema) })
  get(@Param('id', new ZodValidationPipe(IdParamSchema)) id: string) {
    return this.queries.branch(id);
  }

  @Post()
  @Permission('geo.referential', 'APPROVE')
  @ApiOperation({ summary: 'Créer un hub ou une agence' })
  @ApiOkResponse({ schema: zodToOpenApi(BranchSchema) })
  create(@ZodBody(CreateBranchBodySchema) body: CreateBranchBody, @CurrentUser() user: Principal) {
    return this.commands.create(body, user.userId);
  }

  @Patch(':id')
  @Permission('geo.referential', 'APPROVE')
  @ApiOkResponse({ schema: zodToOpenApi(BranchSchema) })
  update(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(UpdateBranchBodySchema) body: UpdateBranchBody,
  ) {
    return this.commands.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('geo.referential', 'APPROVE')
  @ApiOperation({ summary: 'Supprimer un hub ou une agence qui ne sert plus (décision n° 68)' })
  @ApiNoContentResponse({ description: 'Agence supprimée, code libéré' })
  async delete(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
  ): Promise<void> {
    await this.commands.delete(id, query.version);
  }
}
