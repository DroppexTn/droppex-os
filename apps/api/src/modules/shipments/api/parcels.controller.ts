import { Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { Idempotent } from '../../../core/idempotency/idempotent.decorator.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { ParcelCommands } from '../application/parcel.commands.js';
import { ParcelQueries } from '../application/parcel.queries.js';
import {
  ParcelBodySchema,
  ParcelFormDataSchema,
  ParcelListQuerySchema,
  ParcelPageSchema,
  ParcelRefParamSchema,
  ParcelSchema,
  RecipientPhoneParamSchema,
  RecipientSchema,
  SmartPasteBodySchema,
  SmartPasteResultSchema,
  TimelineSchema,
  UpdateParcelBodySchema,
  VersionQuerySchema,
  type ParcelBody,
  type ParcelListQuery,
  type SmartPasteBody,
  type UpdateParcelBody,
  type VersionQuery,
} from './parcels.schemas.js';

/**
 * Colis du marchand depuis le portail (DS-03 §4 et §5, DS-04 §4 ; DAT §8 `/parcels`) : fonction
 * `parcels`, READ pour lire (toute l'équipe Pro sauf le Comptable, limitée à ses boutiques
 * affectées, DS-04 §3.1 lignes 3 et 9), WRITE pour créer, modifier et supprimer un brouillon EXCR.
 * Le compte est celui du périmètre de l'utilisateur (`404 ACCOUNT_NOT_FOUND` sans compte).
 */
@ApiTags('parcels')
@ApiBearerAuth()
@Controller()
export class ParcelsController {
  constructor(
    @Inject(ParcelQueries) private readonly queries: ParcelQueries,
    @Inject(ParcelCommands) private readonly commands: ParcelCommands,
  ) {}

  @Get('parcels')
  @Permission('parcels', 'READ')
  @ApiOperation({ summary: 'Mes colis (onglets Colis créés et Colis actifs, filtres, pages)' })
  @ApiOkResponse({ schema: zodToOpenApi(ParcelPageSchema) })
  list(@ZodQuery(ParcelListQuerySchema) query: ParcelListQuery, @CurrentUser() user: Principal) {
    return this.queries.list(user, query, { page: query.page, pageSize: query.pageSize });
  }

  /** Avant `GET parcels/:ref` : `form-data` ne doit pas être lu comme une référence */
  @Get('parcels/form-data')
  @Permission('parcels', 'READ')
  @ApiOperation({ summary: 'Données du formulaire de création (coûts, assurance, listes)' })
  @ApiOkResponse({ schema: zodToOpenApi(ParcelFormDataSchema) })
  formData(@CurrentUser() user: Principal) {
    return this.queries.formData(user);
  }

  @Get('parcels/:ref')
  @Permission('parcels', 'READ')
  @ApiOperation({ summary: 'Fiche d’un de mes colis (cartons, échange, frais)' })
  @ApiOkResponse({ schema: zodToOpenApi(ParcelSchema) })
  find(
    @Param('ref', new ZodValidationPipe(ParcelRefParamSchema)) ref: string,
    @CurrentUser() user: Principal,
  ) {
    return this.queries.find(user, ref);
  }

  @Get('parcels/:ref/timeline')
  @Permission('parcels', 'READ')
  @ApiOperation({ summary: 'Frise chronologique d’un de mes colis' })
  @ApiOkResponse({ schema: zodToOpenApi(TimelineSchema) })
  timeline(
    @Param('ref', new ZodValidationPipe(ParcelRefParamSchema)) ref: string,
    @CurrentUser() user: Principal,
  ) {
    return this.queries.timeline(user, ref);
  }

  @Post('parcels')
  @Permission('parcels', 'WRITE')
  @Idempotent({ required: true })
  @ApiOperation({ summary: 'Créer un colis (brouillon EXCR ; une Idempotency-Key par tentative)' })
  @ApiCreatedResponse({ schema: zodToOpenApi(ParcelSchema) })
  create(@ZodBody(ParcelBodySchema) body: ParcelBody, @CurrentUser() user: Principal) {
    return this.commands.create(user, body);
  }

  @Patch('parcels/:ref')
  @Permission('parcels', 'WRITE')
  @ApiOperation({ summary: 'Modifier un de mes brouillons EXCR (frais recalculés)' })
  @ApiOkResponse({ schema: zodToOpenApi(ParcelSchema) })
  update(
    @Param('ref', new ZodValidationPipe(ParcelRefParamSchema)) ref: string,
    @ZodBody(UpdateParcelBodySchema) body: UpdateParcelBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.update(user, ref, body);
  }

  @Delete('parcels/:ref')
  @HttpCode(204)
  @Permission('parcels', 'WRITE')
  @ApiOperation({ summary: 'Supprimer un de mes brouillons EXCR (suppression douce)' })
  @ApiNoContentResponse()
  async delete(
    @Param('ref', new ZodValidationPipe(ParcelRefParamSchema)) ref: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    await this.commands.delete(user, ref, query.version);
  }

  @Post('parcels/smart-paste')
  @Permission('parcels', 'WRITE')
  @ApiOperation({ summary: 'Analyser un message client collé (Smart Paste) ; ne crée rien' })
  @ApiOkResponse({ schema: zodToOpenApi(SmartPasteResultSchema) })
  smartPaste(@ZodBody(SmartPasteBodySchema) body: SmartPasteBody, @CurrentUser() user: Principal) {
    return this.queries.smartPaste(user, body.text);
  }

  @Get('recipients/:phone')
  @Permission('parcels', 'WRITE')
  @ApiOperation({
    summary: 'Dernier destinataire du compte pour ce numéro (auto-complétion) ; null sinon',
  })
  @ApiOkResponse({ schema: zodToOpenApi(RecipientSchema.nullable()) })
  recipient(
    @Param('phone', new ZodValidationPipe(RecipientPhoneParamSchema)) phone: string,
    @CurrentUser() user: Principal,
  ) {
    return this.queries.recipient(user, phone);
  }
}
