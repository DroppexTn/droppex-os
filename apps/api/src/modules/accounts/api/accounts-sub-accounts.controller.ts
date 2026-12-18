import { Controller, Get, Inject, Param, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { AccountResolver } from '../application/account-resolver.js';
import { SubAccountQueries } from '../application/sub-account.queries.js';
import { IdParamSchema } from './accounts.schemas.js';
import { SubAccountListSchema } from './sub-accounts.schemas.js';
import { inlineFileHeaders, SubAccountIdParam } from './sub-accounts.shared.js';

const AccountIdParam = () => Param('id', new ZodValidationPipe(IdParamSchema));

/**
 * Boutiques (sous-comptes) d'un compte client, vues par le personnel depuis la fiche du compte
 * (DS-04 §10.1 ; décisions n° 104 et 108) : **lecture seule**, fonction `accounts` READ. Seul le
 * gérant Pro crée, modifie et supprime ses boutiques, depuis le portail (`/sub-accounts`, fonction
 * `pro.shops`). Compte hors périmètre ou hors portefeuille : introuvable (404, décision n° 93) ;
 * boutiques d'un compte Lite lisibles, gelées (décision n° 105).
 */
@ApiTags('accounts')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsSubAccountsController {
  constructor(
    @Inject(AccountResolver) private readonly accounts: AccountResolver,
    @Inject(SubAccountQueries) private readonly queries: SubAccountQueries,
  ) {}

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
