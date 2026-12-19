import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { Idempotent } from '../../../core/idempotency/idempotent.decorator.js';
import { ZodBody } from '../../../core/validation/zod-params.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { LabelCommands } from '../application/label.commands.js';
import { LabelQueries } from '../application/label.queries.js';
import {
  LabelBatchBodySchema,
  LabelBatchIdParamSchema,
  LabelBatchSchema,
  type LabelBatchBody,
} from './labels.schemas.js';

/** Date du jour à Tunis (« 2026-12-19 ») pour le nom du fichier */
const tunisDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis' });

/**
 * Bordereaux du marchand (DS-03 §4.2 et §5.1, DS-04 §5 ; DAT §8 `POST /labels` → tâche ;
 * décisions n° 117 à 120) : fonction `labels`, WRITE pour imprimer (Gérant, Lite, Magasinier ;
 * DS-04 §3.1 ligne 4), READ pour suivre son lot. Le PDF est préparé par le worker lourd.
 */
@ApiTags('labels')
@ApiBearerAuth()
@Controller('labels')
export class LabelsController {
  constructor(
    @Inject(LabelCommands) private readonly commands: LabelCommands,
    @Inject(LabelQueries) private readonly queries: LabelQueries,
  ) {}

  @Post()
  @HttpCode(202)
  @Permission('labels', 'WRITE')
  @Idempotent({ required: true })
  @ApiOperation({
    summary: 'Demander les bordereaux de colis (A4, A4 éco 2 ou 4 par page) ; PDF préparé ensuite',
  })
  @ApiAcceptedResponse({ schema: zodToOpenApi(LabelBatchSchema) })
  request(@ZodBody(LabelBatchBodySchema) body: LabelBatchBody, @CurrentUser() user: Principal) {
    return this.commands.request(user, body);
  }

  @Get(':id')
  @Permission('labels', 'READ')
  @ApiOperation({ summary: 'État d’un de mes lots de bordereaux' })
  @ApiOkResponse({ schema: zodToOpenApi(LabelBatchSchema) })
  find(
    @Param('id', new ZodValidationPipe(LabelBatchIdParamSchema)) id: string,
    @CurrentUser() user: Principal,
  ) {
    return this.queries.find(user, id);
  }

  @Get(':id/pdf')
  @Permission('labels', 'READ')
  @ApiOperation({ summary: 'PDF d’un de mes lots de bordereaux prêt' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async pdf(
    @Param('id', new ZodValidationPipe(LabelBatchIdParamSchema)) id: string,
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.queries.pdf(user, id);
    response.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `inline; filename="bordereaux-${tunisDate.format(file.createdAt)}.pdf"`,
    });
    return new StreamableFile(file.stream, { type: 'application/pdf', length: file.size });
  }
}
