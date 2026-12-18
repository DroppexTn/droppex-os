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
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Permission } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { Idempotent } from '../../../core/idempotency/idempotent.decorator.js';
import { ZodBody, ZodQuery } from '../../../core/validation/zod-params.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { TeamCommands } from '../application/team/team.commands.js';
import { TeamQueries } from '../application/team/team.queries.js';
import {
  CreatedTeamMemberSchema,
  CreateTeamMemberBodySchema,
  IdParamSchema,
  IssueCredentialsBodySchema,
  IssuedTeamCredentialsSchema,
  SetTeamAccessBodySchema,
  TeamMemberListSchema,
  TeamMemberSchema,
  TeamRoleListSchema,
  UpdateTeamMemberBodySchema,
  VersionBodySchema,
  VersionQuerySchema,
  type CreateTeamMemberBody,
  type IssueCredentialsBody,
  type SetTeamAccessBody,
  type UpdateTeamMemberBody,
} from './team.schemas.js';

const MemberIdParam = () => Param('id', new ZodValidationPipe(IdParamSchema));

/**
 * Équipe d'un compte Pro Sender, gérée par son gérant depuis le portail (DS-04 §3 « Gouvernance
 * d'équipe », DAT §8 `/team`, DAT §13 `team`), fonction `pro.team` : READ pour lire, APPROVE pour
 * créer, modifier, affecter, remettre les accès, couper, réactiver et supprimer (rôle `PRO_GERANT`,
 * décision n° 106). Le compte est celui du périmètre de l'appelant (`404 ACCOUNT_NOT_FOUND` sinon) ;
 * compte en Dropship Lite : lecture seule, `409 TEAM_REQUIRES_PRO` (décision n° 107). Jamais sur
 * soi-même ni sur le propriétaire du compte ; membre hors du compte introuvable (404).
 */
@ApiTags('team')
@ApiBearerAuth()
@Controller('team')
export class TeamController {
  constructor(
    @Inject(TeamQueries) private readonly queries: TeamQueries,
    @Inject(TeamCommands) private readonly commands: TeamCommands,
  ) {}

  @Get('roles')
  @Permission('pro.team', 'READ')
  @ApiOperation({
    summary:
      'Profils attribuables à un collaborateur (DS-04 §3.1), affectables ou non aux boutiques',
  })
  @ApiOkResponse({ schema: zodToOpenApi(TeamRoleListSchema) })
  roles(@CurrentUser() user: Principal) {
    return this.queries.listProfiles(user);
  }

  @Get('users')
  @Permission('pro.team', 'READ')
  @ApiOperation({ summary: 'Mon équipe : propriétaire d’abord, puis les collaborateurs par nom' })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberListSchema) })
  list(@CurrentUser() user: Principal) {
    return this.queries.listMembers(user);
  }

  @Get('users/:id')
  @Permission('pro.team', 'READ')
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberSchema) })
  get(@MemberIdParam() id: string, @CurrentUser() user: Principal) {
    return this.queries.getMember(user, id);
  }

  @Post('users')
  @Permission('pro.team', 'APPROVE')
  @Header('Cache-Control', 'no-store')
  @Idempotent({ required: false })
  @ApiOperation({
    summary: 'Ajouter un collaborateur avec son profil et ses boutiques (offre Pro seulement)',
    description:
      'Mot de passe provisoire généré par le serveur (décisions n° 61 et 102). EMAIL : envoyé à l’adresse du collaborateur (422 CREDENTIALS_EMAIL_MISSING sans e-mail ; rien n’est créé si l’envoi échoue, 503 CREDENTIALS_EMAIL_FAILED). COPY : renvoyé une seule fois dans `password`.',
  })
  @ApiCreatedResponse({ schema: zodToOpenApi(CreatedTeamMemberSchema) })
  create(
    @ZodBody(CreateTeamMemberBodySchema) body: CreateTeamMemberBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.create(user, body);
  }

  @Patch('users/:id')
  @Permission('pro.team', 'APPROVE')
  @ApiOperation({ summary: 'Nom, e-mail, téléphone, langue d’un collaborateur' })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberSchema) })
  update(
    @MemberIdParam() id: string,
    @ZodBody(UpdateTeamMemberBodySchema) body: UpdateTeamMemberBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.update(user, id, body);
  }

  @Put('users/:id/access')
  @Permission('pro.team', 'APPROVE')
  @ApiOperation({
    summary: 'Profil et boutiques affectées (DS-04 §3.1 ligne 9) ; sessions coupées',
  })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberSchema) })
  setAccess(
    @MemberIdParam() id: string,
    @ZodBody(SetTeamAccessBodySchema) body: SetTeamAccessBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.setAccess(user, id, body);
  }

  @Post('users/:id/credentials')
  @HttpCode(200)
  @Permission('pro.team', 'APPROVE')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Nouveaux accès d’un collaborateur (décision n° 61)',
    description:
      'Mot de passe provisoire généré par le serveur, sessions coupées. EMAIL : envoyé à son adresse (rien ne change si l’envoi échoue). COPY : renvoyé une seule fois.',
  })
  @ApiOkResponse({ schema: zodToOpenApi(IssuedTeamCredentialsSchema) })
  issueCredentials(
    @MemberIdParam() id: string,
    @ZodBody(IssueCredentialsBodySchema) body: IssueCredentialsBody,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.issueCredentials(user, id, body);
  }

  @Post('users/:id/disable')
  @HttpCode(200)
  @Permission('pro.team', 'APPROVE')
  @ApiOperation({ summary: 'Couper un collaborateur et toutes ses sessions' })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberSchema) })
  disable(
    @MemberIdParam() id: string,
    @ZodBody(VersionBodySchema) body: z.infer<typeof VersionBodySchema>,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.disable(user, id, body.version);
  }

  @Post('users/:id/enable')
  @HttpCode(200)
  @Permission('pro.team', 'APPROVE')
  @ApiOperation({ summary: 'Réactiver un collaborateur' })
  @ApiOkResponse({ schema: zodToOpenApi(TeamMemberSchema) })
  enable(
    @MemberIdParam() id: string,
    @ZodBody(VersionBodySchema) body: z.infer<typeof VersionBodySchema>,
    @CurrentUser() user: Principal,
  ) {
    return this.commands.enable(user, id, body.version);
  }

  @Delete('users/:id')
  @HttpCode(204)
  @Permission('pro.team', 'APPROVE')
  @ApiOperation({
    summary: 'Retirer un collaborateur (suppression douce, décision n° 61)',
    description:
      'Compte coupé avec ses sessions, e-mail et téléphone libérés ; absent ensuite (404).',
  })
  @ApiNoContentResponse({ description: 'Collaborateur retiré' })
  async delete(
    @MemberIdParam() id: string,
    @ZodQuery(VersionQuerySchema) query: z.infer<typeof VersionQuerySchema>,
    @CurrentUser() user: Principal,
  ): Promise<void> {
    await this.commands.delete(user, id, query.version);
  }
}
