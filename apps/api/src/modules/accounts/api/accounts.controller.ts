import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiProduces,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { Idempotent } from '../../../core/idempotency/idempotent.decorator.js';
import { FileErrors } from '../../../core/files/file-errors.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { AccountCommands } from '../application/account.commands.js';
import { AccountQueries } from '../application/account.queries.js';
import { AccountTeamQuery } from '../application/account-team.query.js';
import { TeamMemberListSchema } from '../../identity/public/team-member.js';
import { UPLOAD_HARD_LIMIT_BYTES } from '../application/accounts.settings.js';
import {
  AccountDefaultsSchema,
  AccountListQuerySchema,
  SalesRepListSchema,
  AddAccountDocumentsBodySchema,
  ChangeAccountOfferBodySchema,
  type ChangeAccountOfferBody,
  UploadedFileSchema,
  type AddAccountDocumentsBody,
  type UploadedFileDto,
  AccountPageSchema,
  AccountSchema,
  AccountWithCredentialsSchema,
  CreateAccountBodySchema,
  IdParamSchema,
  IssueAccountCredentialsBodySchema,
  IssuedAccountCredentialsSchema,
  SetPickupAddressBodySchema,
  UpdateAccountBodySchema,
  VersionBodySchema,
  VersionQuerySchema,
  type AccountListQuery,
  type CreateAccountBody,
  type IssueAccountCredentialsBody,
  type SetPickupAddressBody,
  type UpdateAccountBody,
  type VersionBody,
  type VersionQuery,
} from './accounts.schemas.js';

const AccountIdParam = () => Param('id', new ZodValidationPipe(IdParamSchema));
const DocumentIdParam = () => Param('documentId', new ZodValidationPipe(IdParamSchema));

/**
 * Comptes clients Lite et Pro (DS-07 §6.1, décisions n° 70 à 87), fonction `accounts` : READ pour
 * lire ; WRITE pour créer, modifier et remettre les accès (Commercial) ; APPROVE pour désactiver,
 * réactiver et supprimer (Directeur Commercial, Super Admin ; décision n° 86). Comptes hors périmètre
 * introuvables (404, décision n° 85).
 */
@ApiTags('accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsController {
  constructor(
    @Inject(AccountQueries) private readonly queries: AccountQueries,
    @Inject(AccountCommands) private readonly commands: AccountCommands,
    @Inject(AccountTeamQuery) private readonly team: AccountTeamQuery,
  ) {}

  @Get()
  @Permission('accounts', 'READ')
  @ApiOperation({ summary: 'Comptes clients du périmètre, les plus récents d’abord' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountPageSchema) })
  list(@ZodQuery(AccountListQuerySchema) query: AccountListQuery, @CurrentUser() user: Principal) {
    return this.queries.list(user, query);
  }

  @Get('defaults')
  @Permission('accounts', 'WRITE')
  @ApiOperation({
    summary: 'Valeurs proposées à la création d’un compte : agence et coûts (décision n° 92)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(AccountDefaultsSchema) })
  defaults(@CurrentUser() user: Principal) {
    return this.queries.defaults(user);
  }

  @Get('sales-reps')
  @Permission('accounts', 'READ')
  @ApiOperation({
    summary:
      'Commerciaux responsables possibles : tous avec Validation, soi-même sinon (décision n° 93)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(SalesRepListSchema) })
  salesReps(@CurrentUser() user: Principal) {
    return this.queries.salesReps(user);
  }

  @Post('files')
  @Permission('accounts', 'WRITE')
  @UseInterceptors(
    // Sans `dest`, multer garde le fichier en mémoire (`buffer`) : rien n'est écrit sur le disque
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_HARD_LIMIT_BYTES, files: 1, fields: 0, parts: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    required: true,
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary:
      'Envoyer une image (JPEG, PNG, WebP) ou un PDF de pièce légale ; à citer ensuite dans « documents »',
  })
  @ApiCreatedResponse({ schema: zodToOpenApi(UploadedFileSchema) })
  async uploadFile(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @CurrentUser() user: Principal,
  ): Promise<UploadedFileDto> {
    if (!file) throw FileErrors.missing();
    const stored = await this.commands.uploadDocumentFile(user, file.buffer);
    return { fileId: stored.id, mime: stored.mime, size: stored.size };
  }

  @Get(':id')
  @Permission('accounts', 'READ')
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  get(@AccountIdParam() id: string, @CurrentUser() user: Principal) {
    return this.queries.get(user, id);
  }

  @Get(':id/team')
  @Permission('accounts', 'READ')
  @ApiOperation({
    summary:
      'Équipe du compte en lecture : propriétaire et collaborateurs (DS-04 §3, décision n° 106) ; gérée par le gérant depuis le portail',
  })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberListSchema) })
  listTeam(@AccountIdParam() id: string, @CurrentUser() user: Principal) {
    return this.team.list(user, id);
  }

  @Post()
  @Permission('accounts', 'WRITE')
  @Header('Cache-Control', 'no-store')
  // Double clic, nouvelle tentative après une coupure : un seul compte (DAT §12)
  @Idempotent({ required: false })
  @ApiOperation({
    summary:
      'Créer un compte client, son adresse de ramassage et son propriétaire ; accès par e-mail ou copie',
  })
  @ApiCreatedResponse({ schema: zodToOpenApi(AccountWithCredentialsSchema) })
  create(
    @ZodBody(CreateAccountBodySchema) body: CreateAccountBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.create(user, body);
  }

  @Patch(':id')
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Modifier la fiche (l’offre ne change pas ici)' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  update(
    @AccountIdParam() id: string,
    @ZodBody(UpdateAccountBodySchema) body: UpdateAccountBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.update(user, id, body);
  }

  @Put(':id/pickup-address')
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Remplacer l’adresse de ramassage' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  setPickupAddress(
    @AccountIdParam() id: string,
    @ZodBody(SetPickupAddressBodySchema) body: SetPickupAddressBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.setPickupAddress(user, id, body);
  }

  @Post(':id/documents')
  @HttpCode(200)
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Ajouter des images de pièces légales déjà envoyées' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  addDocuments(
    @AccountIdParam() id: string,
    @ZodBody(AddAccountDocumentsBodySchema) body: AddAccountDocumentsBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.addDocuments(user, id, body);
  }

  @Delete(':id/documents/:documentId')
  @HttpCode(204)
  @Permission('accounts', 'WRITE')
  @ApiOperation({ summary: 'Retirer une image (jamais la dernière exigée par le type fiscal)' })
  @ApiNoContentResponse()
  async removeDocument(
    @AccountIdParam() id: string,
    @DocumentIdParam() documentId: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ) {
    await this.commands.removeDocument(user, id, documentId, query.version);
  }

  @Get(':id/documents/:documentId/content')
  @Permission('accounts', 'READ')
  @ApiOperation({ summary: 'Contenu d’une image ou d’un PDF de pièce légale' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async documentContent(
    @AccountIdParam() id: string,
    @DocumentIdParam() documentId: string,
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.queries.documentContent(user, id, documentId);
    const pdf = file.mime === 'application/pdf';
    response.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': pdf ? 'attachment; filename="document.pdf"' : 'inline',
    });
    return new StreamableFile(file.stream, { type: file.mime, length: file.size });
  }

  @Post(':id/credentials')
  @HttpCode(200)
  @Permission('accounts', 'WRITE')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Nouveaux accès du propriétaire (mot de passe provisoire, sessions coupées)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(IssuedAccountCredentialsSchema) })
  issueCredentials(
    @AccountIdParam() id: string,
    @ZodBody(IssueAccountCredentialsBodySchema) body: IssueAccountCredentialsBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.issueCredentials(user, id, body.delivery);
  }

  @Put(':id/offer')
  @Permission('accounts', 'APPROVE')
  @ApiOperation({
    summary:
      'Changer l’offre du compte (Lite ou Pro) et le rôle de son propriétaire (décision n° 94)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  changeOffer(
    @AccountIdParam() id: string,
    @ZodBody(ChangeAccountOfferBodySchema) body: ChangeAccountOfferBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.changeOffer(user, id, body.version, body.offer);
  }

  @Post(':id/disable')
  @HttpCode(200)
  @Permission('accounts', 'APPROVE')
  @ApiOperation({ summary: 'Désactiver le compte et couper ses utilisateurs' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  disable(
    @AccountIdParam() id: string,
    @ZodBody(VersionBodySchema) body: VersionBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.setStatus(user, id, body.version, 'DISABLED');
  }

  @Post(':id/enable')
  @HttpCode(200)
  @Permission('accounts', 'APPROVE')
  @ApiOperation({ summary: 'Réactiver le compte et ses utilisateurs' })
  @ApiOkResponse({ schema: zodToOpenApi(AccountSchema) })
  enable(
    @AccountIdParam() id: string,
    @ZodBody(VersionBodySchema) body: VersionBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.setStatus(user, id, body.version, 'ACTIVE');
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('accounts', 'APPROVE')
  @ApiOperation({ summary: 'Supprimer le compte (suppression douce, identifiants libérés)' })
  @ApiNoContentResponse()
  async delete(
    @AccountIdParam() id: string,
    @ZodQuery(VersionQuerySchema) query: VersionQuery,
    @CurrentUser() user: Principal,
  ) {
    await this.commands.delete(user, id, query.version);
  }
}
