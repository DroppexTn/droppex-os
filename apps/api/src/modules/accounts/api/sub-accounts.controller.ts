import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { FileErrors } from '../../../core/files/file-errors.js';
import { Idempotent } from '../../../core/idempotency/idempotent.decorator.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { AccountResolver } from '../application/account-resolver.js';
import { UPLOAD_HARD_LIMIT_BYTES } from '../application/accounts.settings.js';
import { SubAccountCommands } from '../application/sub-account.commands.js';
import { SubAccountQueries } from '../application/sub-account.queries.js';
import {
  UploadedFileSchema,
  VersionQuerySchema,
  type UploadedFileDto,
  type VersionQuery,
} from './accounts.schemas.js';
import {
  SubAccountBodySchema,
  SubAccountListSchema,
  SubAccountSchema,
  UpdateSubAccountBodySchema,
  type SubAccountBody,
  type UpdateSubAccountBody,
} from './sub-accounts.schemas.js';
import { ApiFileUpload, inlineFileHeaders, SubAccountIdParam } from './sub-accounts.shared.js';

/**
 * Boutiques (sous-comptes) du compte Pro Sender d'un marchand, depuis le portail (DS-04 §10.1,
 * DAT §8 `/sub-accounts`, DAT §13 `shops`) : fonction `pro.shops`, READ pour lire (toute l'équipe Pro,
 * limitée à ses boutiques affectées, DS-04 §3.1 ligne 9), WRITE pour créer, modifier et supprimer
 * (gérant, décision n° 104, sans validation du Directeur Commercial). Le compte est celui du périmètre
 * de l'utilisateur ; compte en Lite : lecture seule, `409 SUB_ACCOUNTS_REQUIRE_PRO` (décision n° 105).
 */
@ApiTags('sub-accounts')
@ApiBearerAuth()
@Controller('sub-accounts')
export class SubAccountsController {
  constructor(
    @Inject(AccountResolver) private readonly accounts: AccountResolver,
    @Inject(SubAccountQueries) private readonly queries: SubAccountQueries,
    @Inject(SubAccountCommands) private readonly commands: SubAccountCommands,
  ) {}

  @Get()
  @Permission('pro.shops', 'READ')
  @ApiOperation({
    summary: 'Mes boutiques (celles de mon affectation, ou toutes celles du compte)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(SubAccountListSchema) })
  async list(@CurrentUser() user: Principal) {
    const account = await this.accounts.forMerchant(user);
    return this.queries.list(user, account.id);
  }

  @Post('files')
  @Permission('pro.shops', 'WRITE')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1, fields: 0, parts: 1 },
    }),
  )
  @ApiFileUpload()
  @ApiOperation({
    summary:
      'Envoyer le logo d’une boutique (JPEG, PNG, WebP) ; à citer ensuite dans « logoFileId »',
  })
  @ApiCreatedResponse({ schema: zodToOpenApi(UploadedFileSchema) })
  async uploadLogo(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @CurrentUser() user: Principal,
  ): Promise<UploadedFileDto> {
    if (!file) throw FileErrors.missing();
    // Le compte doit exister et être en Pro : un marchand Lite n'envoie rien (décision n° 105)
    const account = await this.accounts.forMerchant(user);
    this.commands.assertWritable(account);
    const stored = await this.commands.uploadLogo(user, file.buffer);
    return { fileId: stored.id, mime: stored.mime, size: stored.size };
  }

  @Post()
  @Permission('pro.shops', 'WRITE')
  @Idempotent({ required: false })
  @ApiOperation({ summary: 'Créer une boutique de mon compte (offre Pro seulement)' })
  @ApiCreatedResponse({ schema: zodToOpenApi(SubAccountSchema) })
  async create(
    @ZodBody(SubAccountBodySchema) body: SubAccountBody,
    @CurrentUser() user: Principal,
  ) {
    const account = await this.accounts.forMerchant(user);
    return this.commands.create(user, account, body);
  }

  @Patch(':id')
  @Permission('pro.shops', 'WRITE')
  @ApiOperation({ summary: 'Modifier le nom ou le logo d’une de mes boutiques' })
  @ApiOkResponse({ schema: zodToOpenApi(SubAccountSchema) })
  async update(
    @SubAccountIdParam('id') id: string,
    @ZodBody(UpdateSubAccountBodySchema) body: UpdateSubAccountBody,
    @CurrentUser() user: Principal,
  ) {
    const account = await this.accounts.forMerchant(user);
    return this.commands.update(user, account, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('pro.shops', 'WRITE')
  @ApiOperation({ summary: 'Supprimer une de mes boutiques (suppression douce)' })
  @ApiNoContentResponse()
  async delete(
    @SubAccountIdParam('id') id: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    const account = await this.accounts.forMerchant(user);
    await this.commands.delete(user, account, id, query.version);
  }

  @Get(':id/logo')
  @Permission('pro.shops', 'READ')
  @ApiOperation({ summary: 'Logo d’une de mes boutiques' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async logo(
    @SubAccountIdParam('id') id: string,
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const account = await this.accounts.forMerchant(user);
    const file = await this.queries.logoContent(user, account.id, id);
    inlineFileHeaders(response);
    return new StreamableFile(file.stream, { type: file.mime, length: file.size });
  }
}
