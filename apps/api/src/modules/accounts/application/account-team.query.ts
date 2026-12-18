import { Inject, Injectable } from '@nestjs/common';
import type { Principal } from '../../../core/auth/principal.js';
import { IdentityFacade } from '../../identity/public/identity.facade.js';
import type { TeamMemberDto } from '../../identity/public/team-member.js';
import { AccountResolver } from './account-resolver.js';

/**
 * Équipe d'un compte client lue par le personnel (back-office, onglet « Équipe » en lecture, décision
 * n° 106) : compte du périmètre et du portefeuille (décision n° 93, sinon 404), membres par la façade
 * `identity`. La gestion reste au gérant, depuis le portail (`/team`).
 */
@Injectable()
export class AccountTeamQuery {
  constructor(
    @Inject(AccountResolver) private readonly accounts: AccountResolver,
    @Inject(IdentityFacade) private readonly identity: IdentityFacade,
  ) {}

  async list(actor: Principal, accountId: string): Promise<TeamMemberDto[]> {
    const account = await this.accounts.forStaff(actor, accountId);
    return this.identity.listAccountTeam(account.id);
  }
}
