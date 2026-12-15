import { Module } from '@nestjs/common';
import { GeoModule } from '../geo/public/geo-public.module.js';
import { IdentityModule } from '../identity/public/identity-public.module.js';
import { AccountsPortsModule } from './accounts-ports.module.js';
import { AccountsController } from './api/accounts.controller.js';
import { AccountCommands } from './application/account.commands.js';
import { AccountQueries } from './application/account.queries.js';
import { AccountView } from './application/account-view.js';
import { AccountsRepository } from './infrastructure/accounts.repository.js';

/**
 * Comptes clients Lite et Pro (DAT §5 `accounts`, DS-07 §6.1) : création avec l'adresse de ramassage
 * et le propriétaire, fiche, accès, statut, suppression douce. Appelle les façades `geo` et
 * `identity` ; fournit à `geo` le port `BRANCH_CLIENT_ACCOUNT_USAGE` (voir `CLAUDE.md` du module).
 */
@Module({
  imports: [GeoModule, IdentityModule, AccountsPortsModule],
  controllers: [AccountsController],
  providers: [AccountsRepository, AccountCommands, AccountQueries, AccountView],
})
export class AccountsModule {}
