import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../../core/audit/audit.service.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../../core/clock/clock.js';
import { isUniqueViolation } from '../../../../core/database/prisma-errors.js';
import { Transactional } from '../../../../core/database/transactions.js';
import { EventsService } from '../../../../core/events/events.service.js';
import type {
  CreatedTeamMemberDto,
  CreateTeamMemberBody,
  IssueCredentialsBody,
  IssuedTeamCredentialsDto,
  SetTeamAccessBody,
  UpdateTeamMemberBody,
} from '../../api/team.schemas.js';
import type { TeamMemberDto } from '../../public/team-member.js';
import {
  TEAM_EVENTS,
  type TeamEventType,
  type TeamMemberChangedPayload,
} from '../../public/events.js';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from '../../domain/generate-password.js';
import { teamScopes } from '../../domain/team-rules.js';
import {
  AccessAdminRepository,
  type AdminUserRow,
} from '../../infrastructure/access-admin.repository.js';
import { IdentityRepository } from '../../infrastructure/identity.repository.js';
import { PasswordHasher } from '../../infrastructure/password-hasher.js';
import { AccessAdminSupport } from '../admin/access-admin.support.js';
import { AccessErrors, type IdentifierField } from '../admin/access-errors.js';
import { CredentialsMailer } from '../admin/credentials-mailer.js';
import { TeamAccess } from './team-access.js';

/** Identifiants renseignés, signalés quand l'index unique refuse sans dire lequel */
function given(identifiers: { email?: string | null; phone?: string | null }): IdentifierField[] {
  const fields: IdentifierField[] = [];
  if (identifiers.email) fields.push('email');
  if (identifiers.phone) fields.push('phone');
  return fields;
}

const roleRefs = (user: AdminUserRow) =>
  user.roles.map((ur) => ({ id: ur.role.id, code: ur.role.code }));
const scopeRefs = (user: AdminUserRow) =>
  user.scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId }));

/**
 * Collaborateurs d'un compte Pro Sender, gérés par son gérant depuis le portail (DS-04 §3 et §3.1,
 * DAT §8 `/team`, DAT §10 ; décisions n° 106 et 107). Même mécanique que `/admin` (décisions n° 50,
 * 61, 102) : une action = une transaction, audit `identity.user.*` marqué `via: 'team'`, événement
 * dans l'outbox, cache des droits invalidé et jetons coupés après le commit.
 */
@Injectable()
export class TeamCommands {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(IdentityRepository) private readonly identity: IdentityRepository,
    @Inject(TeamAccess) private readonly access: TeamAccess,
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CredentialsMailer) private readonly credentialsMailer: CredentialsMailer,
  ) {}

  /**
   * Décisions n° 61 et 102 : mot de passe provisoire généré par le serveur ; `EMAIL` l'envoie en
   * dernière étape de la transaction (envoi impossible : rien n'est créé), `COPY` le renvoie une fois.
   */
  async create(actor: Principal, body: CreateTeamMemberBody): Promise<CreatedTeamMemberDto> {
    const email = body.email ?? null;
    const phone = body.phone ?? null;
    if (body.credentialsDelivery === 'EMAIL' && !email) {
      throw AccessErrors.credentialsEmailMissing();
    }
    const { minLength } = await this.support.passwordPolicy();
    const password = generatePassword(Math.max(GENERATED_PASSWORD_LENGTH, minLength));
    await this.support.checkPassword(password, [email, phone], false);
    const passwordHash = await this.hasher.hash(password);
    const member = await this.createInTransaction(actor, body, {
      email,
      phone,
      password,
      passwordHash,
    });
    return { ...member, password: body.credentialsDelivery === 'COPY' ? password : null };
  }

  @Transactional()
  private async createInTransaction(
    actor: Principal,
    body: CreateTeamMemberBody,
    {
      email,
      phone,
      password,
      passwordHash,
    }: { email: string | null; phone: string | null; password: string; passwordHash: string },
  ): Promise<TeamMemberDto> {
    const account = await this.access.writableAccount(actor);
    const role = await this.access.profileToGrant(actor, body.roleId);
    const subAccountIds = await this.access.assignmentsToGrant(
      role,
      body.subAccountIds,
      account.id,
    );
    const taken = await this.repository.takenIdentifiers({ email, phone });
    if (taken.length > 0) throw AccessErrors.identifierTaken(taken);
    const user = await this.repository
      .createUser({
        audience: 'MERCHANT',
        email,
        phone,
        displayName: body.displayName,
        passwordHash,
        locale: body.locale,
        // Pas de 2FA pour les marchands (rôles non sensibles, décision n° 55)
        mfaEnabled: false,
        weakPasswordAllowed: false,
        createdBy: actor.userId,
        roleIds: [role.id],
        scopes: teamScopes(account.id, subAccountIds),
      })
      .catch((error: unknown) => {
        throw isUniqueViolation(error)
          ? AccessErrors.identifierTaken(given({ email, phone }))
          : error;
      });
    // Ni adresse, ni téléphone, ni mot de passe dans l'audit (DAT §11)
    await this.audit.record({
      action: 'identity.user.created',
      targetType: 'user',
      targetId: user.id,
      after: {
        via: 'team',
        accountId: account.id,
        audience: user.audience,
        roles: roleRefs(user),
        scopes: scopeRefs(user),
        hasEmail: email !== null,
        hasPhone: phone !== null,
        credentialsDelivery: body.credentialsDelivery,
      },
    });
    await this.publish(TEAM_EVENTS.created, user.id, account.id, user.version);
    if (body.credentialsDelivery === 'EMAIL') {
      // Dernière étape de la transaction : un e-mail non parti annule la création
      await this.credentialsMailer
        .send(
          {
            email: email!,
            identifier: email!,
            displayName: user.displayName,
            locale: user.locale,
            audience: user.audience,
          },
          password,
        )
        .catch(() => {
          throw AccessErrors.credentialsEmailFailed();
        });
    }
    return this.access.toDto(account.id, user);
  }

  /** Nom, e-mail, téléphone, langue (e-mail ou téléphone toujours présent, décision n° 98) */
  @Transactional()
  async update(
    actor: Principal,
    userId: string,
    body: UpdateTeamMemberBody,
  ): Promise<TeamMemberDto> {
    const account = await this.access.writableAccount(actor);
    const user = await this.access.manageableMember(actor, account.id, userId);
    const email = body.email === undefined ? user.email : body.email;
    const phone = body.phone === undefined ? user.phone : body.phone;
    if (!email && !phone) throw AccessErrors.identifierRequired();
    const taken = await this.repository.takenIdentifiers({ email, phone }, userId);
    if (taken.length > 0) throw AccessErrors.identifierTaken(taken);
    const changes = {
      ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
      ...(body.locale !== undefined ? { locale: body.locale } : {}),
    };
    await this.repository.updateUser(userId, body.version, changes).catch((error: unknown) => {
      throw isUniqueViolation(error)
        ? AccessErrors.identifierTaken(given({ email: body.email, phone: body.phone }))
        : error;
    });
    const updated = await this.reload(account.id, userId);
    await this.audit.record({
      action: 'identity.user.updated',
      targetType: 'user',
      targetId: userId,
      before: { hasEmail: user.email !== null, hasPhone: user.phone !== null },
      after: {
        via: 'team',
        accountId: account.id,
        fields: Object.keys(changes).sort(),
        hasEmail: email !== null,
        hasPhone: phone !== null,
      },
    });
    await this.publish(TEAM_EVENTS.updated, userId, account.id, updated.version);
    return this.access.toDto(account.id, updated);
  }

  /** Profil et boutiques affectées, ensemble (DS-04 §3.1) ; droits relus, sessions coupées (DAT §10) */
  async setAccess(
    actor: Principal,
    userId: string,
    body: SetTeamAccessBody,
  ): Promise<TeamMemberDto> {
    const { member, families } = await this.setAccessInTransaction(actor, userId, body);
    await this.support.afterCommit([userId], families);
    return member;
  }

  @Transactional()
  private async setAccessInTransaction(
    actor: Principal,
    userId: string,
    body: SetTeamAccessBody,
  ): Promise<{ member: TeamMemberDto; families: string[] }> {
    const account = await this.access.writableAccount(actor);
    const user = await this.access.manageableMember(actor, account.id, userId);
    const role = await this.access.profileToGrant(actor, body.roleId);
    const subAccountIds = await this.access.assignmentsToGrant(
      role,
      body.subAccountIds,
      account.id,
    );
    const scopes = teamScopes(account.id, subAccountIds);
    await this.repository.updateUser(userId, body.version, {}, { cutRights: true });
    await this.repository.replaceRoles(userId, [role.id]);
    await this.repository.replaceScopes(userId, scopes);
    // Un périmètre réduit ne doit plus servir : les jetons déjà émis sont refusés
    const families = await this.revokeSessions(userId);
    const updated = await this.reload(account.id, userId);
    await this.audit.record({
      action: 'identity.user.roles_changed',
      targetType: 'user',
      targetId: userId,
      before: { roles: roleRefs(user), scopes: scopeRefs(user) },
      after: {
        via: 'team',
        accountId: account.id,
        roles: roleRefs(updated),
        scopes: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })),
      },
    });
    await this.publish(TEAM_EVENTS.updated, userId, account.id, updated.version);
    return { member: await this.access.toDto(account.id, updated), families };
  }

  /** Décision n° 61 : nouveaux accès du collaborateur (mot de passe provisoire, sessions coupées) */
  async issueCredentials(
    actor: Principal,
    userId: string,
    body: IssueCredentialsBody,
  ): Promise<IssuedTeamCredentialsDto> {
    const { minLength } = await this.support.passwordPolicy();
    const password = generatePassword(Math.max(GENERATED_PASSWORD_LENGTH, minLength));
    const passwordHash = await this.hasher.hash(password);
    const { member, families } = await this.issueCredentialsInTransaction(
      actor,
      userId,
      body,
      password,
      passwordHash,
    );
    await this.support.afterCommit([userId], families);
    return { member, password: body.delivery === 'COPY' ? password : null };
  }

  @Transactional()
  private async issueCredentialsInTransaction(
    actor: Principal,
    userId: string,
    body: IssueCredentialsBody,
    password: string,
    passwordHash: string,
  ): Promise<{ member: TeamMemberDto; families: string[] }> {
    const account = await this.access.writableAccount(actor);
    const user = await this.access.manageableMember(actor, account.id, userId);
    if (body.delivery === 'EMAIL' && !user.email) throw AccessErrors.credentialsEmailMissing();
    await this.support.checkPassword(password, [user.email, user.phone], user.weakPasswordAllowed);
    await this.repository.updateUser(
      userId,
      body.version,
      { passwordHash, passwordChangedAt: this.clock.now() },
      { cutRights: true },
    );
    const families = await this.revokeSessions(userId);
    // Jamais le mot de passe ni son empreinte dans l'audit (DAT §11)
    await this.audit.record({
      action: 'identity.user.credentials_issued',
      targetType: 'user',
      targetId: userId,
      after: { via: 'team', accountId: account.id, delivery: body.delivery },
    });
    const updated = await this.reload(account.id, userId);
    await this.publish(TEAM_EVENTS.updated, userId, account.id, updated.version);
    if (body.delivery === 'EMAIL') {
      await this.credentialsMailer
        .send(
          {
            email: user.email!,
            identifier: user.email!,
            displayName: user.displayName,
            locale: user.locale,
            audience: user.audience,
          },
          password,
        )
        .catch(() => {
          throw AccessErrors.credentialsEmailFailed();
        });
    }
    return { member: await this.access.toDto(account.id, updated), families };
  }

  /** Coupe le collaborateur et toutes ses sessions (DAT §10). */
  async disable(actor: Principal, userId: string, version: number): Promise<TeamMemberDto> {
    const { member, families } = await this.setStatusInTransaction(
      actor,
      userId,
      version,
      'DISABLED',
    );
    await this.support.afterCommit([userId], families);
    return member;
  }

  async enable(actor: Principal, userId: string, version: number): Promise<TeamMemberDto> {
    const { member } = await this.setStatusInTransaction(actor, userId, version, 'ACTIVE');
    await this.support.afterCommit([userId]);
    return member;
  }

  @Transactional()
  private async setStatusInTransaction(
    actor: Principal,
    userId: string,
    version: number,
    status: 'ACTIVE' | 'DISABLED',
  ): Promise<{ member: TeamMemberDto; families: string[] }> {
    const account = await this.access.writableAccount(actor);
    const user = await this.access.manageableMember(actor, account.id, userId);
    await this.repository.updateUser(userId, version, { status }, { cutRights: true });
    const families = status === 'DISABLED' ? await this.revokeSessions(userId) : [];
    await this.audit.record({
      action: status === 'DISABLED' ? 'identity.user.disabled' : 'identity.user.enabled',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status },
      after: { via: 'team', accountId: account.id, status },
    });
    const updated = await this.reload(account.id, userId);
    await this.publish(TEAM_EVENTS.updated, userId, account.id, updated.version);
    return { member: await this.access.toDto(account.id, updated), families };
  }

  /**
   * Décisions n° 61 et 67 : suppression douce. Compte coupé avec ses sessions, e-mail et téléphone
   * libérés ; la ligne reste pour l'historique.
   */
  async delete(actor: Principal, userId: string, version: number): Promise<void> {
    const families = await this.deleteInTransaction(actor, userId, version);
    await this.support.afterCommit([userId], families);
  }

  @Transactional()
  private async deleteInTransaction(
    actor: Principal,
    userId: string,
    version: number,
  ): Promise<string[]> {
    const account = await this.access.writableAccount(actor);
    const user = await this.access.manageableMember(actor, account.id, userId);
    await this.repository.updateUser(
      userId,
      version,
      { status: 'DISABLED', deletedAt: this.clock.now(), email: null, phone: null },
      { cutRights: true },
    );
    const families = await this.revokeSessions(userId);
    await this.audit.record({
      action: 'identity.user.deleted',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status, hasEmail: user.email !== null, hasPhone: user.phone !== null },
      after: {
        via: 'team',
        accountId: account.id,
        status: 'DISABLED',
        hasEmail: false,
        hasPhone: false,
      },
    });
    await this.publish(TEAM_EVENTS.deleted, userId, account.id, null);
    return families;
  }

  /** Événement dans l'outbox (DAT §9), dans la transaction ; identifiants seulement. */
  private publish(
    type: TeamEventType,
    userId: string,
    accountId: string,
    version: number | null,
  ): Promise<void> {
    const payload: TeamMemberChangedPayload = { userId, accountId };
    return this.events.publish({
      type,
      aggregate: { type: 'team_member', id: userId, ...(version !== null ? { version } : {}) },
      scope: { accountId },
      payload,
    });
  }

  /** Révoque les jetons de renouvellement ; les familles servent à refuser aussi les jetons d'accès. */
  private async revokeSessions(userId: string): Promise<string[]> {
    const families = await this.identity.activeFamilies(userId);
    await this.identity.revokeAllSessions(userId, this.clock.now());
    return families;
  }

  private async reload(accountId: string, userId: string): Promise<AdminUserRow> {
    return (await this.repository.findAccountUser(accountId, userId))!;
  }
}
