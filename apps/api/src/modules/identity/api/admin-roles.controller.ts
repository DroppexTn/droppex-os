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
import { AdminRoleCommands } from '../application/admin/admin-role.commands.js';
import { AdminQueries } from '../application/admin/admin.queries.js';
import {
  CreateRoleBodySchema,
  IdParamSchema,
  PasswordPolicySchema,
  PermissionCatalogSchema,
  RoleSchema,
  UpdateRoleBodySchema,
  VersionQuerySchema,
  type CreateRoleBody,
  type UpdateRoleBody,
} from './admin.schemas.js';

/**
 * Rôles et catalogue des droits (décision n° 50, DAT §10) : fonction `access`, READ pour lire,
 * APPROVE pour créer, modifier ou supprimer (DAT §8 : attribution des rôles en `access:APPROVE`).
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminRolesController {
  constructor(
    @Inject(AdminQueries) private readonly queries: AdminQueries,
    @Inject(AdminRoleCommands) private readonly roles: AdminRoleCommands,
  ) {}

  @Get('permissions')
  @Permission('access', 'READ')
  @ApiOperation({ summary: 'Catalogue des fonctions de droits et des niveaux (DAT §10)' })
  @ApiOkResponse({ schema: zodToOpenApi(PermissionCatalogSchema) })
  catalogue() {
    return this.queries.catalogue();
  }

  @Get('password-policy')
  @Permission('access', 'READ')
  @ApiOperation({ summary: 'Longueurs minimales des mots de passe (DAT §10, décision n° 60)' })
  @ApiOkResponse({ schema: zodToOpenApi(PasswordPolicySchema) })
  passwordPolicy() {
    return this.queries.passwordPolicy();
  }

  @Get('roles')
  @Permission('access', 'READ')
  @ApiOperation({ summary: 'Rôles du personnel et des livreurs, avec leurs droits' })
  @ApiOkResponse({ schema: zodToOpenApi(z.array(RoleSchema)) })
  list() {
    return this.queries.listRoles();
  }

  @Get('roles/:id')
  @Permission('access', 'READ')
  @ApiOkResponse({ schema: zodToOpenApi(RoleSchema) })
  get(@Param('id', new ZodValidationPipe(IdParamSchema)) id: string) {
    return this.queries.getRole(id);
  }

  @Post('roles')
  @Permission('access', 'APPROVE')
  @ApiOperation({ summary: 'Rôle personnalisé ; jamais plus de droits que les siens' })
  @ApiOkResponse({ schema: zodToOpenApi(RoleSchema) })
  create(@ZodBody(CreateRoleBodySchema) body: CreateRoleBody, @CurrentUser() user: Principal) {
    return this.roles.create(user, body);
  }

  @Patch('roles/:id')
  @Permission('access', 'APPROVE')
  @ApiOperation({
    summary: 'Nom et droits d’un rôle (livré ou personnalisé ; droits du Super Admin verrouillés)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(RoleSchema) })
  update(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodBody(UpdateRoleBodySchema) body: UpdateRoleBody,
    @CurrentUser() user: Principal,
  ) {
    return this.roles.update(user, id, body);
  }

  @Delete('roles/:id')
  @HttpCode(204)
  @Permission('access', 'APPROVE')
  @ApiOperation({ summary: 'Supprimer un rôle personnalisé qui n’est plus attribué' })
  @ApiNoContentResponse({ description: 'Rôle supprimé' })
  async delete(
    @Param('id', new ZodValidationPipe(IdParamSchema)) id: string,
    @ZodQuery(VersionQuerySchema) query: z.infer<typeof VersionQuerySchema>,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    await this.roles.delete(user, id, query.version);
  }
}
