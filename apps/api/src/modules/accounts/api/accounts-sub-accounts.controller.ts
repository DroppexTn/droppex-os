import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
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
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { AccountResolver } from '../application/account-resolver.js';
import { UPLOAD_HARD_LIMIT_BYTES } from '../application/accounts.settings.js';
import { SubAccountCommands } from '../application/sub-account.commands.js';
import { SubAccountQueries } from '../application/sub-account.queries.js';
import {
  IdParamSchema,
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

const AccountIdParam = () => Param('id', new ZodValidationPipe(IdParamSchema));

/**
 * Boutiques (sous-comptes) d'un compte client, vues par le personnel depuis la fiche du compte
 * (DS-04 §10.1 ; décision n° 104) : fonction `accounts`, READ pour lire, WRITE pour créer, modifier et
 * supprimer. Compte hors périmètre ou hors portefeuille : introuvable (404, décision n° 93). Compte en
 * Lite : lecture seule, toute écriture répond `409 SUB_ACCOUNTS_REQUIRE_PRO` (décision n° 105).
 */
@ApiTags('accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsSubAccountsController {
  constructor(
    @Inject(AccountResolver) private readonly accounts: AccountResolver,
    @Inject(SubAccountQueries) private readonly queries: SubAccountQueries,
    @Inject(SubAccountCommands) private readonly commands: SubAccountCommands,
  ) {}

  @Post('sub-account-files')
  @Permission('accounts', 'WRITE')
  @UseInterceptors(
    // Sans `dest`, multer garde le fichier en mémoire (`buffer`) : rien n'est écrit sur le disque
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
    const stored = await this.commands.uploadLogo(user, file.buffer);
    return { fileId: stored.id, mime: stored.mime, size: stored.size };
  }

  @Get(':id/sub-accounts')
  @Permission('accounts', 'READ')
  @ApiOperation({
    summary: 'Boutiques du compte client (toutes, même en Lite où elles sont gelées)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(SubAccountListSchema) })
  async list(@AccountIdParam() id: string, @CurrentUser() user: Principal) {
    const account = await this.accounts.forStaff(user, id);
    return this.queries.list(user, account.id);
  }

  @Post(':id/sub-accounts')
  @Permission('accounts', 'WRITE')
  // Double clic, nouvelle tentative après une coupure : une seule boutique (DAT §12)
  @Idempotent({ required: false })
  @ApiOperation({ summary: 'Créer une boutique du compte (offre Pro seulement)' })
  @ApiCreatedResponse({ schema: zodToOpenApi(SubAccountSchema) })
  async create(
    @AccountIdParam() id: string,
    @ZodBody(SubAccountBodySchema) body: SubAccountBody,
    @CurrentUser() user: Principal,
  ) {
    const account = await this.accounts.forStaff(user, id);
    return this.commands.create(user, account, body);
  }

  @Patch(':id/sub-accounts/:subId')
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Modifier le nom ou le logo d’une boutique (offre Pro seulement)' })
  @ApiOkResponse({ schema: zodToOpenApi(SubAccountSchema) })
  async update(
    @AccountIdParam() id: string,
    @SubAccountIdParam('subId') subId: string,
    @ZodBody(UpdateSubAccountBodySchema) body: UpdateSubAccountBody,
    @CurrentUser() user: Principal,
  ) {
    const account = await this.accounts.forStaff(user, id);
    return this.commands.update(user, account, subId, body);
  }

  @Delete(':id/sub-accounts/:subId')
  @HttpCode(204)
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Supprimer une boutique (suppression douce, offre Pro seulement)' })
  @ApiNoContentResponse()
  async delete(
    @AccountIdParam() id: string,
    @SubAccountIdParam('subId') subId: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    const account = await this.accounts.forStaff(user, id);
    await this.commands.delete(user, account, subId, query.version);
  }

  @Get(':id/sub-accounts/:subId/logo')
  @Permission('accounts', 'READ')
  @ApiOperation({ summary: 'Logo d’une boutique' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async logo(
    @AccountIdParam() id: string,
    @SubAccountIdParam('subId') subId: string,
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const account = await this.accounts.forStaff(user, id);
    const file = await this.queries.logoContent(user, account.id, subId);
    inlineFileHeaders(response);
    return new StreamableFile(file.stream, { type: file.mime, length: file.size });
  }
}
