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
} from '@nestjs/common';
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
import { AdminUserCommands } from '../application/admin/admin-user.commands.js';
import { AdminQueries } from '../application/admin/admin.queries.js';
import {
  AdminUserSchema,
  AdminUserWithWarningsSchema,
  CreateUserBodySchema,
  CreatedUserSchema,
  IdParamSchema,
  IssueCredentialsBodySchema,
  IssuedCredentialsSchema,
  ResetPasswordBodySchema,
  SetMfaBodySchema,
  SetWeakPasswordBodySchema,
  SetUserRolesBodySchema,
  SetUserScopesBodySchema,
  UpdateUserBodySchema,
  UserListQuerySchema,
  UserPageSchema,
  VersionBodySchema,
  VersionQuerySchema,
  type CreateUserBody,
  type IssueCredentialsBody,
  type ResetPasswordBody,
  type SetMfaBody,
  type SetWeakPasswordBody,
  type SetUserRolesBody,
  type SetUserScopesBody,
  type UpdateUserBody,
  type UserListQuery,
} from './admin.schemas.js';

const UserIdParam = () => Param('id', new ZodValidationPipe(IdParamSchema));

/**
 * Comptes du personnel et des livreurs (décision n° 50, DAT §8, §10), fonction `access` :
 * READ pour lire ; WRITE pour le profil, le statut, le mot de passe, les sessions et la double
 * authentification (la désactiver demande APPROVE) ; APPROVE pour créer et attribuer rôles et
 * périmètres. Jamais sur son propre compte ; comptes hors périmètre introuvables (404).
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    @Inject(AdminQueries) private readonly queries: AdminQueries,
    @Inject(AdminUserCommands) private readonly users: AdminUserCommands,
  ) {}

  @Get()
  @Permission('access', 'READ')
  @ApiOperation({
    summary: 'Comptes du périmètre, les plus récents d’abord, pagination par curseur',
  })
  @ApiOkResponse({ schema: zodToOpenApi(UserPageSchema) })
  list(@ZodQuery(UserListQuerySchema) query: UserListQuery, @CurrentUser() user: Principal) {
    return this.queries.listUsers(user, query);
  }

  @Get(':id')
  @Permission('access', 'READ')
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  get(@UserIdParam() id: string, @CurrentUser() user: Principal) {
    return this.queries.getUser(user, id);
  }

  @Post()
  @Permission('access', 'APPROVE')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Créer un compte avec ses rôles et périmètres',
    description:
      'Décision n° 102 : mot de passe provisoire généré par le serveur. EMAIL : envoyé à l’adresse du compte (422 CREDENTIALS_EMAIL_MISSING sans e-mail ; rien n’est créé si l’envoi échoue, 503 CREDENTIALS_EMAIL_FAILED). COPY : renvoyé une seule fois dans `password`.',
  })
  @ApiOkResponse({ schema: zodToOpenApi(CreatedUserSchema) })
  create(@ZodBody(CreateUserBodySchema) body: CreateUserBody, @CurrentUser() user: Principal) {
    return this.users.create(user, body);
  }

  @Patch(':id')
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Nom, e-mail, téléphone, langue' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  update(
    @UserIdParam() id: string,
    @ZodBody(UpdateUserBodySchema) body: UpdateUserBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.update(user, id, body);
  }

  @Put(':id/roles')
  @Permission('access', 'APPROVE')
  @ApiOperation({ summary: 'Remplacer les rôles (droits relus immédiatement)' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setRoles(
    @UserIdParam() id: string,
    @ZodBody(SetUserRolesBodySchema) body: SetUserRolesBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setRoles(user, id, body);
  }

  @Put(':id/scopes')
  @Permission('access', 'APPROVE')
  @ApiOperation({ summary: 'Remplacer les périmètres : GLOBAL, BRANCH (agence)' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setScopes(
    @UserIdParam() id: string,
    @ZodBody(SetUserScopesBodySchema) body: SetUserScopesBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setScopes(user, id, body);
  }

  @Put(':id/mfa')
  @Permission('access', 'WRITE')
  @ApiOperation({
    summary: '2FA du compte : activée ou désactivée (désactiver demande Validation)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setMfa(
    @UserIdParam() id: string,
    @ZodBody(SetMfaBodySchema) body: SetMfaBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setMfa(user, id, body);
  }

  @Put(':id/weak-password')
  @Permission('access', 'APPROVE')
  @ApiOperation({
    summary: 'Mots de passe faibles autorisés sur le compte (décision n° 60)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setWeakPassword(
    @UserIdParam() id: string,
    @ZodBody(SetWeakPasswordBodySchema) body: SetWeakPasswordBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setWeakPassword(user, id, body);
  }

  @Post(':id/password')
  @HttpCode(200)
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Nouveau mot de passe ; coupe toutes ses sessions' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserWithWarningsSchema) })
  resetPassword(
    @UserIdParam() id: string,
    @ZodBody(ResetPasswordBodySchema) body: ResetPasswordBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.resetPassword(user, id, body);
  }

  @Post(':id/disable')
  @HttpCode(200)
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Couper le compte et toutes ses sessions' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  disable(
    @UserIdParam() id: string,
    @ZodBody(VersionBodySchema) body: z.infer<typeof VersionBodySchema>,
    @CurrentUser() user: Principal,
  ) {
    return this.users.disable(user, id, body.version);
  }

  @Post(':id/enable')
  @HttpCode(200)
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Réactiver le compte' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  enable(
    @UserIdParam() id: string,
    @ZodBody(VersionBodySchema) body: z.infer<typeof VersionBodySchema>,
    @CurrentUser() user: Principal,
  ) {
    return this.users.enable(user, id, body.version);
  }

  @Post(':id/sessions/revoke')
  @HttpCode(204)
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Déconnecter le compte de tous ses appareils' })
  @ApiNoContentResponse({ description: 'Sessions révoquées' })
  async revokeSessions(@UserIdParam() id: string, @CurrentUser() user: Principal): Promise<void> {
    await this.users.revokeAllSessions(user, id);
  }

  @Post(':id/credentials')
  @HttpCode(200)
  @Permission('access', 'WRITE')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Nouveaux accès (décision n° 61)',
    description:
      'Mot de passe provisoire généré par le serveur, sessions coupées. EMAIL : envoyé à l’adresse du compte (rien ne change si l’envoi échoue, 503 CREDENTIALS_EMAIL_FAILED). COPY : renvoyé une seule fois.',
  })
  @ApiOkResponse({ schema: zodToOpenApi(IssuedCredentialsSchema) })
  issueCredentials(
    @UserIdParam() id: string,
    @ZodBody(IssueCredentialsBodySchema) body: IssueCredentialsBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.issueCredentials(user, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permission('access', 'WRITE')
  @ApiOperation({
    summary: 'Supprimer le compte (suppression douce, décision n° 61)',
    description:
      'Compte coupé avec toutes ses sessions, e-mail et téléphone libérés ; absent des listes ensuite (404).',
  })
  @ApiNoContentResponse({ description: 'Compte supprimé' })
  async delete(
    @UserIdParam() id: string,
    @ZodQuery(VersionQuerySchema) query: z.infer<typeof VersionQuerySchema>,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    await this.users.delete(user, id, query.version);
  }
}
