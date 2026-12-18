import { Controller, HttpCode, Inject, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { CurrentUser } from '../../../core/auth/decorators.js';
import type { Principal } from '../../../core/auth/principal.js';
import { ZodBody } from '../../../core/validation/zod-params.js';
import { ScreenLockSessionCommands } from '../application/screen-lock/screen-lock-session.commands.js';
import { ScreenLockSettingsCommands } from '../application/screen-lock/screen-lock-settings.commands.js';
import {
  DisableScreenLockBodySchema,
  SetScreenLockPinBodySchema,
  UnlockScreenBodySchema,
  UpdateScreenLockBodySchema,
} from './identity.schemas.js';

/**
 * Verrouillage de l'écran par PIN personnel de 4 chiffres (décision n° 101) : tout utilisateur connecté,
 * quel que soit son public. Le verrou ne coupe ni le jeton ni la session ; aucune autre route n'est
 * refusée pendant le verrouillage. Aucun refus en 401 ici (le client y verrait une session perdue).
 */
@ApiTags('identity')
@ApiBearerAuth()
@Controller('me/screen-lock')
export class ScreenLockController {
  constructor(
    @Inject(ScreenLockSettingsCommands) private readonly settings: ScreenLockSettingsCommands,
    @Inject(ScreenLockSessionCommands) private readonly sessions: ScreenLockSessionCommands,
  ) {}

  @Put()
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Activer le verrouillage de l’écran ou changer son PIN (mot de passe actuel exigé ; 422 CURRENT_PASSWORD_INVALID ; tout PIN de 4 chiffres)',
  })
  @ApiNoContentResponse({ description: 'PIN enregistré, verrouillage activé' })
  async setPin(
    @CurrentUser() user: Principal,
    @ZodBody(SetScreenLockPinBodySchema) body: z.infer<typeof SetScreenLockPinBodySchema>,
  ): Promise<void> {
    await this.settings.setPin(user, body.currentPassword, body.pin);
  }

  @Patch()
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Délai de verrouillage automatique après inactivité : 5, 15, 30 minutes ou null (jamais)',
  })
  @ApiNoContentResponse({ description: 'Délai enregistré' })
  async update(
    @CurrentUser() user: Principal,
    @ZodBody(UpdateScreenLockBodySchema) body: z.infer<typeof UpdateScreenLockBodySchema>,
  ): Promise<void> {
    await this.settings.updateIdle(user, body.idleMinutes);
  }

  @Post('disable')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Désactiver le verrouillage de l’écran (mot de passe actuel exigé ; le PIN est gardé)',
  })
  @ApiNoContentResponse({ description: 'Verrouillage désactivé' })
  async disable(
    @CurrentUser() user: Principal,
    @ZodBody(DisableScreenLockBodySchema) body: z.infer<typeof DisableScreenLockBodySchema>,
  ): Promise<void> {
    await this.settings.disable(user, body.currentPassword);
  }

  @Post('lock')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Verrouiller l’écran de cette session (la session et les actions en cours continuent)',
  })
  @ApiNoContentResponse({ description: 'Session notée verrouillée' })
  async lock(@CurrentUser() user: Principal): Promise<void> {
    await this.sessions.lock(user);
  }

  @Post('unlock')
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Déverrouiller par le PIN ; faux : 422 SCREEN_LOCK_PIN_INVALID avec remainingAttempts ; dernier essai : 403 SCREEN_LOCK_ATTEMPTS_EXCEEDED, session fermée',
  })
  @ApiNoContentResponse({ description: 'Écran déverrouillé' })
  async unlock(
    @CurrentUser() user: Principal,
    @ZodBody(UnlockScreenBodySchema) body: z.infer<typeof UnlockScreenBodySchema>,
  ): Promise<void> {
    await this.sessions.unlock(user, body.pin);
  }
}
