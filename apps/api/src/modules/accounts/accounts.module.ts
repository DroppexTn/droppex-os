import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { IdentityModule } from '../identity/public/identity-public.module.js';
import { AccountsPortsModule } from './accounts-ports.module.js';
import { AccountsController } from './api/accounts.controller.js';
import { AccountsSubAccountsController } from './api/accounts-sub-accounts.controller.js';
import { SubAccountsController } from './api/sub-accounts.controller.js';
import { AccountCommands } from './application/account.commands.js';
import { AccountQueries } from './application/account.queries.js';
import { AccountResolver } from './application/account-resolver.js';
import { AccountTeamQuery } from './application/account-team.query.js';
import { AccountView } from './application/account-view.js';
import { SubAccountCommands } from './application/sub-account.commands.js';
import { SubAccountQueries } from './application/sub-account.queries.js';
import { AccountsFacade } from './public/accounts.facade.js';
import { AccountsRepository } from './infrastructure/accounts.repository.js';
import { SubAccountsRepository } from './infrastructure/sub-accounts.repository.js';

/**
 * Comptes clients Lite et Pro (DAT §5 `accounts`, DS-07 §6.1) : création avec l'adresse de ramassage
 * et le propriétaire, fiche, accès, statut, suppression douce ; sous-comptes (boutiques) des comptes
 * Pro (DS-04 §10.1, routes `/accounts/{id}/sub-accounts` pour le personnel et `/sub-accounts` pour le
 * marchand). Appelle les façades `geo` et `identity` ; fournit à `geo` le port
 * `BRANCH_CLIENT_ACCOUNT_USAGE` (voir `CLAUDE.md` du module).
 */
@Module({
  imports: [GeoModule, IdentityModule, AccountsPortsModule],
  controllers: [AccountsController, AccountsSubAccountsController, SubAccountsController],
  providers: [
    AccountsRepository,
    AccountCommands,
    AccountQueries,
    AccountView,
    AccountResolver,
    AccountTeamQuery,
    SubAccountsRepository,
    SubAccountQueries,
    SubAccountCommands,
    AccountsFacade,
  ],
  exports: [AccountsFacade],
})
export class AccountsModule {}
