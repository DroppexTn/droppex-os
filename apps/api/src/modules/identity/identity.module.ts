import { Module } from '@nestjs/common';
import { PRINCIPAL_RESOLVER } from '../../core/auth/principal.js';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { AdminRolesController } from './api/admin-roles.controller.js';
import { AdminUsersController } from './api/admin-users.controller.js';
import { AuthController } from './api/auth.controller.js';
import { ScreenLockController } from './api/screen-lock.controller.js';
import { TeamController } from './api/team.controller.js';
import { AccountOwnerService } from './application/account-owner.service.js';
import { AccessAdminSupport } from './application/admin/access-admin.support.js';
import { AdminRoleCommands } from './application/admin/admin-role.commands.js';
import { AdminUserCommands } from './application/admin/admin-user.commands.js';
import { AdminQueries } from './application/admin/admin.queries.js';
import { CredentialsMailer } from './application/admin/credentials-mailer.js';
import { LoginCommand } from './application/login.command.js';
import { LoginThrottle } from './application/login-throttle.js';
import { ChangePasswordCommand } from './application/change-password.command.js';
import { MeQuery } from './application/me.query.js';
import { UpdateLocaleCommand } from './application/update-locale.command.js';
import { EmailMfaChannel, MfaChannels } from './application/mfa-channels.js';
import { MfaCodeStore } from './application/mfa-code.store.js';
import { MfaCommand } from './application/mfa.command.js';
import { PrincipalCache } from './application/principal-cache.js';
import { PrincipalResolverService } from './application/principal-resolver.service.js';
import { IdentityRealtimeAuthenticator } from './application/realtime-authenticator.service.js';
import { SessionCommand } from './application/session.command.js';
import { SessionIssuer } from './application/session-issuer.js';
import { CurrentPasswordCheck } from './application/screen-lock/current-password.check.js';
import { ScreenLockSessionCommands } from './application/screen-lock/screen-lock-session.commands.js';
import { ScreenLockSettingsCommands } from './application/screen-lock/screen-lock-settings.commands.js';
import { ScreenLockStore } from './application/screen-lock/screen-lock.store.js';
import { TeamAccess } from './application/team/team-access.js';
import { TeamCommands } from './application/team/team.commands.js';
import { TeamQueries } from './application/team/team.queries.js';
import { AccountUsersRepository } from './infrastructure/account-users.repository.js';
import { AccessAdminRepository } from './infrastructure/access-admin.repository.js';
import { IdentityRepository } from './infrastructure/identity.repository.js';
import { PasswordHasher } from './infrastructure/password-hasher.js';
import { IdentityPortsModule } from './identity-ports.module.js';
import { IdentityFacade } from './public/identity.facade.js';

/**
 * Identité, droits et périmètres (DAT §5 `identity`, §10). Fournit au socle le port
 * `PRINCIPAL_RESOLVER` (garde HTTP), l'authentificateur temps réel et, par `IdentityPortsModule`,
 * `BRANCH_ACCOUNT_USAGE` (comptes rattachés à une agence, décision n° 68).
 */
@Module({
  // Agences des périmètres vérifiées par la façade de `geo` (couche basse, sans dépendance en retour)
  imports: [GeoModule, IdentityPortsModule],
  controllers: [
    AuthController,
    ScreenLockController,
    AdminUsersController,
    AdminRolesController,
    TeamController,
  ],
  providers: [
    IdentityRepository,
    PasswordHasher,
    PrincipalCache,
    PrincipalResolverService,
    { provide: PRINCIPAL_RESOLVER, useExisting: PrincipalResolverService },
    IdentityRealtimeAuthenticator,
    SessionIssuer,
    LoginThrottle,
    LoginCommand,
    EmailMfaChannel,
    MfaChannels,
    MfaCodeStore,
    MfaCommand,
    SessionCommand,
    MeQuery,
    UpdateLocaleCommand,
    ChangePasswordCommand,
    // Verrouillage de l'écran (décision n° 101)
    ScreenLockStore,
    CurrentPasswordCheck,
    ScreenLockSettingsCommands,
    ScreenLockSessionCommands,
    IdentityFacade,
    // Administration des accès (décision n° 50)
    AccessAdminRepository,
    AccessAdminSupport,
    AdminQueries,
    AdminUserCommands,
    CredentialsMailer,
    AdminRoleCommands,
    // Propriétaires des comptes clients, pour la façade (décisions n° 70 et 71)
    AccountUsersRepository,
    AccountOwnerService,
    // Équipe des comptes Pro Sender, depuis le portail (DS-04 §3, décision n° 106)
    TeamAccess,
    TeamQueries,
    TeamCommands,
  ],
  exports: [PRINCIPAL_RESOLVER, IdentityRealtimeAuthenticator, IdentityFacade, PasswordHasher],
})
export class IdentityModule {}
