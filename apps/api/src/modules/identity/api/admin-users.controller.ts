import { Controller, Get, HttpCode, Inject, Param, Patch, Post, Put } from '@nestjs/common';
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
  CreateUserBodySchema,
  IdParamSchema,
  ResetPasswordBodySchema,
  SetMfaPolicyBodySchema,
  SetUserRolesBodySchema,
  SetUserScopesBodySchema,
  UpdateUserBodySchema,
  UserListQuerySchema,
  UserPageSchema,
  VersionBodySchema,
  type CreateUserBody,
  type ResetPasswordBody,
  type SetMfaPolicyBody,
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
  @ApiOperation({ summary: 'Comptes du périmètre, pagination par curseur' })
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
  @ApiOperation({ summary: 'Créer un compte avec ses rôles et périmètres' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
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
  @ApiOperation({ summary: 'Remplacer les périmètres : GLOBAL, BRANCH (agence), SELF' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setScopes(
    @UserIdParam() id: string,
    @ZodBody(SetUserScopesBodySchema) body: SetUserScopesBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setScopes(user, id, body);
  }

  @Put(':id/mfa-policy')
  @Permission('access', 'WRITE')
  @ApiOperation({
    summary: 'Double authentification : selon le rôle, activée, désactivée (Validation exigée)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
  setMfaPolicy(
    @UserIdParam() id: string,
    @ZodBody(SetMfaPolicyBodySchema) body: SetMfaPolicyBody,
    @CurrentUser() user: Principal,
  ) {
    return this.users.setMfaPolicy(user, id, body);
  }

  @Post(':id/password')
  @HttpCode(200)
  @Permission('access', 'WRITE')
  @ApiOperation({ summary: 'Nouveau mot de passe ; coupe toutes ses sessions' })
  @ApiOkResponse({ schema: zodToOpenApi(AdminUserSchema) })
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
}
