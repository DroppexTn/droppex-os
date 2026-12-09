import { Body, Controller, Get, HttpCode, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Public } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { zodToOpenApi } from '../../../core/docs/zod-to-openapi.js';
import { API_PREFIX } from '../../../core/http/configure-http.js';
import { ZodValidationPipe } from '../../../core/validation/zod-validation.pipe.js';
import { LoginCommand } from '../application/login.command.js';
import { ChangePasswordCommand } from '../application/change-password.command.js';
import { MeQuery } from '../application/me.query.js';
import { UpdateLocaleCommand } from '../application/update-locale.command.js';
import { MfaCommand } from '../application/mfa.command.js';
import { SessionCommand } from '../application/session.command.js';
import type { ClientInfo, IssuedTokens } from '../application/session-issuer.js';
import {
  ChangePasswordBodySchema,
  UpdateLocaleBodySchema,
  type UpdateLocaleBody,
  LoginBodySchema,
  LoginResponseSchema,
  MeSchema,
  MfaResendBodySchema,
  MfaResendResponseSchema,
  MfaVerifyBodySchema,
  RefreshBodySchema,
  TokensSchema,
  type LoginBody,
} from './identity.schemas.js';

/** Cookie du jeton de renouvellement sur le web (DAT §10) : HttpOnly, Secure, SameSite=Strict. */
export const REFRESH_COOKIE = 'droppex_refresh';
const REFRESH_COOKIE_PATH = `/${API_PREFIX}/auth`;
/** L'application Livreur reçoit le jeton de renouvellement dans le corps (coffre sécurisé). */
const MOBILE_CLIENT_HEADER = 'x-droppex-client';

const isMobile = (request: Request) => request.headers[MOBILE_CLIENT_HEADER] === 'mobile';
const clientInfo = (request: Request): ClientInfo => ({ userAgent: request.headers['user-agent'] });

/** Réponse : jeton d'accès dans le corps ; jeton de renouvellement en cookie (web) ou dans le corps (mobile). */
function deliver(request: Request, response: Response, tokens: IssuedTokens) {
  const body = {
    status: 'AUTHENTICATED' as const,
    accessToken: tokens.accessToken,
    expiresIn: tokens.expiresIn,
  };
  if (isMobile(request)) return { ...body, refreshToken: tokens.refreshToken };
  response.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    expires: tokens.refreshExpiresAt,
  });
  return body;
}

/** Connexion, double authentification, renouvellement et déconnexion (DAT §8, §10). */
@ApiTags('identity')
@Controller()
export class AuthController {
  constructor(
    @Inject(LoginCommand) private readonly login: LoginCommand,
    @Inject(MfaCommand) private readonly mfa: MfaCommand,
    @Inject(SessionCommand) private readonly sessions: SessionCommand,
    @Inject(MeQuery) private readonly me: MeQuery,
    @Inject(UpdateLocaleCommand) private readonly updateLocale: UpdateLocaleCommand,
    @Inject(ChangePasswordCommand) private readonly changePassword: ChangePasswordCommand,
  ) {}

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Connexion par e-mail ou téléphone + mot de passe' })
  @ApiOkResponse({ schema: zodToOpenApi(LoginResponseSchema) })
  async signIn(
    @Body(new ZodValidationPipe(LoginBodySchema)) body: LoginBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.login.execute(body.identifier, body.password, clientInfo(request));
    return result.status === 'AUTHENTICATED' ? deliver(request, response, result) : result;
  }

  @Public()
  @Post('auth/mfa/resend')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Nouveau code de vérification pour la même connexion (l’ancien ne vaut plus rien)',
  })
  @ApiOkResponse({ schema: zodToOpenApi(MfaResendResponseSchema) })
  resend(
    @Body(new ZodValidationPipe(MfaResendBodySchema)) body: z.infer<typeof MfaResendBodySchema>,
  ) {
    return this.mfa.resend(body.challengeToken);
  }

  @Public()
  @Post('auth/mfa/verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Code de vérification reçu par e-mail : termine la connexion' })
  @ApiOkResponse({ schema: zodToOpenApi(TokensSchema) })
  async verify(
    @Body(new ZodValidationPipe(MfaVerifyBodySchema)) body: z.infer<typeof MfaVerifyBodySchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return deliver(
      request,
      response,
      await this.mfa.verify(body.challengeToken, body.code, clientInfo(request)),
    );
  }

  @Public()
  @Post('auth/refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Nouveau jeton d’accès ; le jeton de renouvellement change à chaque usage',
  })
  @ApiOkResponse({ schema: zodToOpenApi(TokensSchema) })
  async refresh(
    @Body(new ZodValidationPipe(RefreshBodySchema)) body: z.infer<typeof RefreshBodySchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const fromCookie = (request.cookies as Record<string, string | undefined> | undefined)?.[
      REFRESH_COOKIE
    ];
    const token = isMobile(request) ? body.refreshToken : fromCookie;
    try {
      return deliver(request, response, await this.sessions.refresh(token, clientInfo(request)));
    } catch (error) {
      if (!isMobile(request)) response.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
      throw error;
    }
  }

  @Post('auth/logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'Session révoquée' })
  async logout(
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.logout(user.userId, user.sessionId);
    response.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
  }

  @Post('auth/password')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Changer son mot de passe ; coupe toutes ses sessions' })
  @ApiNoContentResponse({ description: 'Mot de passe changé, se reconnecter' })
  async password(
    @CurrentUser() user: Principal,
    @Body(new ZodValidationPipe(ChangePasswordBodySchema))
    body: z.infer<typeof ChangePasswordBodySchema>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.changePassword.execute(user.userId, body.currentPassword, body.newPassword);
    response.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil, droits et périmètres de l’utilisateur connecté' })
  @ApiOkResponse({ schema: zodToOpenApi(MeSchema) })
  profile(@CurrentUser() user: Principal) {
    return this.me.execute(user);
  }

  @Patch('me/locale')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Langue de l’interface (fr, en, ar), mémorisée dans le profil' })
  @ApiNoContentResponse({ description: 'Langue enregistrée' })
  async locale(
    @CurrentUser() user: Principal,
    @Body(new ZodValidationPipe(UpdateLocaleBodySchema)) body: UpdateLocaleBody,
  ): Promise<void> {
    await this.updateLocale.execute(user.userId, body.locale);
  }
}
