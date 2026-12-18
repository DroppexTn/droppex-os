import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../../../../core/audit/audit.service.js';
import type { Principal } from '../../../../core/auth/principal.js';
import { CLOCK, type Clock } from '../../../../core/clock/clock.js';
import { isUniqueViolation } from '../../../../core/database/prisma-errors.js';
import { Transactional } from '../../../../core/database/transactions.js';
import type {
  AdminUserDto,
  CreateUserBody,
  CreatedUserDto,
  IssueCredentialsBody,
  IssuedCredentialsDto,
  ResetPasswordBody,
  SetMfaBody,
  SetWeakPasswordBody,
  SetUserRolesBody,
  SetUserScopesBody,
  UpdateUserBody,
} from '../../api/admin.schemas.js';
import { canDisableMfa, type ManagedAudience } from '../../domain/access-guards.js';
import type { PasswordWarning } from '../../domain/password-policy.js';
import { GENERATED_PASSWORD_LENGTH, generatePassword } from '../../domain/generate-password.js';
import { defaultMfaFor } from '../../domain/mfa-default.js';
import {
  AccessAdminRepository,
  type AdminUserRow,
} from '../../infrastructure/access-admin.repository.js';
import { IdentityRepository } from '../../infrastructure/identity.repository.js';
import { PasswordHasher } from '../../infrastructure/password-hasher.js';
import { AccessErrors, type IdentifierField } from './access-errors.js';
import { CredentialsMailer } from './credentials-mailer.js';
import { AccessAdminSupport, isActiveSuperAdmin, toAdminUserDto } from './access-admin.support.js';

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
 * Comptes du personnel et des livreurs (décision n° 50, DAT §8, §10) : création, profil, rôles,
 * périmètres, double authentification, mot de passe, statut, sessions. Une action = une transaction ;
 * cache des droits invalidé et jetons coupés après le commit.
 */
@Injectable()
export class AdminUserCommands {
  constructor(
    @Inject(AccessAdminRepository) private readonly repository: AccessAdminRepository,
    @Inject(IdentityRepository) private readonly identity: IdentityRepository,
    @Inject(AccessAdminSupport) private readonly support: AccessAdminSupport,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CredentialsMailer) private readonly credentialsMailer: CredentialsMailer,
  ) {}

  /**
   * Décision n° 102 : comme pour les nouveaux accès (décision n° 61), le mot de passe provisoire est
   * généré par le serveur. `EMAIL` l'envoie à l'adresse du compte en dernière étape de la transaction
   * (envoi impossible : rien n'est créé) ; `COPY` le renvoie une seule fois.
   */
  async create(actor: Principal, body: CreateUserBody): Promise<CreatedUserDto> {
    const email = body.email ?? null;
    const phone = body.phone ?? null;
    if (body.credentialsDelivery === 'EMAIL' && !email) {
      throw AccessErrors.credentialsEmailMissing();
    }
    const { minLength } = await this.support.passwordPolicy();
    const password = generatePassword(Math.max(GENERATED_PASSWORD_LENGTH, minLength));
    // Décision n° 60 : réglage du compte choisi à la création (`access:APPROVE`)
    await this.support.checkPassword(password, [email, phone], body.weakPasswordAllowed);
    const passwordHash = await this.hasher.hash(password);
    const user = await this.createInTransaction(actor, body, {
      email,
      phone,
      password,
      passwordHash,
    });
    return { ...user, password: body.credentialsDelivery === 'COPY' ? password : null };
  }

  @Transactional()
  private async createInTransaction(
    actor: Principal,
    body: CreateUserBody,
    {
      email,
      phone,
      password,
      passwordHash,
    }: { email: string | null; phone: string | null; password: string; passwordHash: string },
  ): Promise<AdminUserDto> {
    const roles = await this.support.rolesToGrant(actor, body.audience, body.roleIds);
    const scopes = await this.support.scopesToGrant(actor, body.audience, body.scopes, roles);
    // Décision n° 55 : choisie à la création, proposée selon la sensibilité des rôles
    const mfaEnabled = body.mfaEnabled ?? defaultMfaFor(roles);
    this.support.assertMfaReachable(email, mfaEnabled);
    const taken = await this.repository.takenIdentifiers({ email, phone });
    if (taken.length > 0) throw AccessErrors.identifierTaken(taken);
    const user = await this.repository
      .createUser({
        audience: body.audience,
        email,
        phone,
        displayName: body.displayName,
        passwordHash,
        locale: body.locale,
        mfaEnabled,
        weakPasswordAllowed: body.weakPasswordAllowed,
        createdBy: actor.userId,
        roleIds: roles.map((r) => r.id),
        scopes,
      })
      .catch((error: unknown) => {
        // Course avec un autre compte : transaction interrompue, on signale les champs envoyés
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
        audience: user.audience,
        roles: roleRefs(user),
        scopes: scopeRefs(user),
        mfaEnabled: user.mfaEnabled,
        mfaProposed: defaultMfaFor(roles),
        hasEmail: email !== null,
        hasPhone: phone !== null,
        weakPasswordAllowed: user.weakPasswordAllowed,
        credentialsDelivery: body.credentialsDelivery,
      },
    });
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
    return toAdminUserDto(user);
  }

  @Transactional()
  async update(actor: Principal, userId: string, body: UpdateUserBody): Promise<AdminUserDto> {
    const user = await this.support.manageableUser(actor, userId);
    const email = body.email === undefined ? user.email : body.email;
    const phone = body.phone === undefined ? user.phone : body.phone;
    if (!email && !phone) throw AccessErrors.identifierRequired();
    this.support.assertMfaReachable(email, user.mfaEnabled);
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
    await this.audit.record({
      action: 'identity.user.updated',
      targetType: 'user',
      targetId: userId,
      before: { hasEmail: user.email !== null, hasPhone: user.phone !== null },
      after: {
        fields: Object.keys(changes).sort(),
        hasEmail: email !== null,
        hasPhone: phone !== null,
      },
    });
    return this.reload(userId);
  }

  async setRoles(actor: Principal, userId: string, body: SetUserRolesBody): Promise<AdminUserDto> {
    const user = await this.setRolesInTransaction(actor, userId, body);
    await this.support.afterCommit([userId]);
    return user;
  }

  @Transactional()
  private async setRolesInTransaction(
    actor: Principal,
    userId: string,
    body: SetUserRolesBody,
  ): Promise<AdminUserDto> {
    const user = await this.support.manageableUser(actor, userId);
    const roles = await this.support.rolesToGrant(
      actor,
      user.audience as 'STAFF' | 'DRIVER',
      body.roleIds,
    );
    // Décision n° 59 : le périmètre (nouveau, ou celui du compte) doit être celui des nouveaux rôles
    const scopes = await this.support.scopesToGrant(
      actor,
      user.audience as ManagedAudience,
      body.scopes ??
        user.scopes.map((sc) => ({ scopeType: sc.scopeType, scopeId: sc.scopeId ?? undefined })),
      roles,
    );
    // La 2FA reste celle du compte : un changement de rôle ne la modifie pas (décision n° 55)
    await this.repository.updateUser(userId, body.version, {}, { cutRights: true });
    await this.repository.replaceRoles(
      userId,
      roles.map((r) => r.id),
    );
    if (body.scopes) await this.repository.replaceScopes(userId, scopes);
    if (isActiveSuperAdmin(user)) await this.support.assertSuperAdminKept();
    const updated = await this.reload(userId);
    await this.audit.record({
      action: 'identity.user.roles_changed',
      targetType: 'user',
      targetId: userId,
      before: { roles: roleRefs(user), ...(body.scopes ? { scopes: scopeRefs(user) } : {}) },
      after: {
        roles: updated.roles.map((r) => ({ id: r.id, code: r.code })),
        ...(body.scopes
          ? { scopes: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })) }
          : {}),
      },
    });
    return updated;
  }

  async setScopes(
    actor: Principal,
    userId: string,
    body: SetUserScopesBody,
  ): Promise<AdminUserDto> {
    const user = await this.setScopesInTransaction(actor, userId, body);
    await this.support.afterCommit([userId]);
    return user;
  }

  @Transactional()
  private async setScopesInTransaction(
    actor: Principal,
    userId: string,
    body: SetUserScopesBody,
  ): Promise<AdminUserDto> {
    const user = await this.support.manageableUser(actor, userId);
    const scopes = await this.support.scopesToGrant(
      actor,
      user.audience as ManagedAudience,
      body.scopes,
      user.roles.map((ur) => ur.role),
    );
    await this.repository.updateUser(userId, body.version, {}, { cutRights: true });
    await this.repository.replaceScopes(userId, scopes);
    if (isActiveSuperAdmin(user)) await this.support.assertSuperAdminKept();
    await this.audit.record({
      action: 'identity.user.scopes_changed',
      targetType: 'user',
      targetId: userId,
      before: { scopes: scopeRefs(user) },
      after: { scopes: scopes.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })) },
    });
    return this.reload(userId);
  }

  /**
   * Décisions n° 50 et 55 : 2FA du compte, activée ou désactivée ; la désactiver demande Validation.
   * Quand elle s'active, les sessions sont coupées : la prochaine connexion demande le code.
   */
  async setMfa(actor: Principal, userId: string, body: SetMfaBody): Promise<AdminUserDto> {
    if (!body.mfaEnabled && !canDisableMfa(actor.permissions))
      throw AccessErrors.mfaDisableNeedsApproval();
    const { user, families } = await this.setMfaInTransaction(actor, userId, body);
    await this.support.afterCommit([userId], families);
    return user;
  }

  @Transactional()
  private async setMfaInTransaction(
    actor: Principal,
    userId: string,
    body: SetMfaBody,
  ): Promise<{ user: AdminUserDto; families: string[] }> {
    const user = await this.support.manageableUser(actor, userId);
    this.support.assertMfaReachable(user.email, body.mfaEnabled);
    await this.repository.updateUser(
      userId,
      body.version,
      { mfaEnabled: body.mfaEnabled },
      { cutRights: true },
    );
    const families = !user.mfaEnabled && body.mfaEnabled ? await this.revokeSessions(userId) : [];
    await this.audit.record({
      action: 'identity.user.mfa_changed',
      targetType: 'user',
      targetId: userId,
      before: { mfaEnabled: user.mfaEnabled },
      after: { mfaEnabled: body.mfaEnabled },
    });
    return { user: await this.reload(userId), families };
  }

  /** Nouveau mot de passe donné par l'administrateur (politique appliquée) ; sessions coupées. */
  async resetPassword(
    actor: Principal,
    userId: string,
    body: ResetPasswordBody,
  ): Promise<AdminUserDto & { passwordWarnings: PasswordWarning[] }> {
    const passwordHash = await this.hasher.hash(body.password);
    const { user, families } = await this.resetPasswordInTransaction(
      actor,
      userId,
      body,
      passwordHash,
    );
    await this.support.afterCommit([userId], families);
    return user;
  }

  @Transactional()
  private async resetPasswordInTransaction(
    actor: Principal,
    userId: string,
    body: ResetPasswordBody,
    passwordHash: string,
  ): Promise<{
    user: AdminUserDto & { passwordWarnings: PasswordWarning[] };
    families: string[];
  }> {
    const user = await this.support.manageableUser(actor, userId);
    // Décision n° 60 : la réinitialisation suit le réglage du compte
    const passwordWarnings = await this.support.checkPassword(
      body.password,
      [user.email, user.phone],
      user.weakPasswordAllowed,
    );
    await this.repository.updateUser(
      userId,
      body.version,
      { passwordHash, passwordChangedAt: this.clock.now() },
      { cutRights: true },
    );
    const families = await this.revokeSessions(userId);
    // Jamais le mot de passe ni son empreinte dans l'audit (DAT §11)
    await this.audit.record({
      action: 'identity.user.password_reset',
      targetType: 'user',
      targetId: userId,
      ...(passwordWarnings.length > 0 && { after: { weakPassword: true } }),
    });
    return { user: { ...(await this.reload(userId)), passwordWarnings }, families };
  }

  /**
   * Décision n° 61 : nouveaux accès du compte. Le mot de passe actuel n'est connu de personne (haché) :
   * le serveur en génère un provisoire, le met en place et coupe les sessions. `EMAIL` l'envoie à
   * l'adresse du compte avant le commit (si l'envoi échoue, rien ne change) ; `COPY` le renvoie une
   * seule fois à l'administrateur.
   */
  async issueCredentials(
    actor: Principal,
    userId: string,
    body: IssueCredentialsBody,
  ): Promise<IssuedCredentialsDto> {
    const { minLength } = await this.support.passwordPolicy();
    const password = generatePassword(Math.max(GENERATED_PASSWORD_LENGTH, minLength));
    const passwordHash = await this.hasher.hash(password);
    const { user, families } = await this.issueCredentialsInTransaction(
      actor,
      userId,
      body,
      password,
      passwordHash,
    );
    await this.support.afterCommit([userId], families);
    return { user, password: body.delivery === 'COPY' ? password : null };
  }

  @Transactional()
  private async issueCredentialsInTransaction(
    actor: Principal,
    userId: string,
    body: IssueCredentialsBody,
    password: string,
    passwordHash: string,
  ): Promise<{ user: AdminUserDto; families: string[] }> {
    const user = await this.support.manageableUser(actor, userId);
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
      after: { delivery: body.delivery },
    });
    if (body.delivery === 'EMAIL') {
      // Dernière étape de la transaction : un e-mail non parti annule tout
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
    return { user: await this.reload(userId), families };
  }

  /**
   * Décision n° 60 : mots de passe faibles autorisés sur le compte (`access:APPROVE`). Le mot de passe
   * actuel ne change pas : le réglage vaut pour les prochains, donnés par l'administrateur ou choisis
   * par la personne.
   */
  @Transactional()
  async setWeakPassword(
    actor: Principal,
    userId: string,
    body: SetWeakPasswordBody,
  ): Promise<AdminUserDto> {
    const user = await this.support.manageableUser(actor, userId);
    await this.repository.updateUser(userId, body.version, {
      weakPasswordAllowed: body.weakPasswordAllowed,
    });
    await this.audit.record({
      action: 'identity.user.weak_password_changed',
      targetType: 'user',
      targetId: userId,
      before: { weakPasswordAllowed: user.weakPasswordAllowed },
      after: { weakPasswordAllowed: body.weakPasswordAllowed },
    });
    return this.reload(userId);
  }

  /** Coupe le compte et toutes ses sessions (DAT §10). */
  async disable(actor: Principal, userId: string, version: number): Promise<AdminUserDto> {
    const { user, families } = await this.setStatusInTransaction(
      actor,
      userId,
      version,
      'DISABLED',
    );
    await this.support.afterCommit([userId], families);
    return user;
  }

  async enable(actor: Principal, userId: string, version: number): Promise<AdminUserDto> {
    const { user } = await this.setStatusInTransaction(actor, userId, version, 'ACTIVE');
    await this.support.afterCommit([userId]);
    return user;
  }

  @Transactional()
  private async setStatusInTransaction(
    actor: Principal,
    userId: string,
    version: number,
    status: 'ACTIVE' | 'DISABLED',
  ): Promise<{ user: AdminUserDto; families: string[] }> {
    const user = await this.support.manageableUser(actor, userId);
    await this.repository.updateUser(userId, version, { status }, { cutRights: true });
    const families = status === 'DISABLED' ? await this.revokeSessions(userId) : [];
    if (status === 'DISABLED' && isActiveSuperAdmin(user))
      await this.support.assertSuperAdminKept();
    await this.audit.record({
      action: status === 'DISABLED' ? 'identity.user.disabled' : 'identity.user.enabled',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status },
      after: { status },
    });
    return { user: await this.reload(userId), families };
  }

  /**
   * Décision n° 61 : suppression douce. Le compte est coupé avec toutes ses sessions, son e-mail et son
   * téléphone sont libérés (réutilisables), il disparaît des listes et des fiches ; la ligne reste pour
   * l'historique (audit). Mêmes garde-fous que la désactivation.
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
    const user = await this.support.manageableUser(actor, userId);
    await this.repository.updateUser(
      userId,
      version,
      { status: 'DISABLED', deletedAt: this.clock.now(), email: null, phone: null },
      { cutRights: true },
    );
    const families = await this.revokeSessions(userId);
    if (isActiveSuperAdmin(user)) await this.support.assertSuperAdminKept();
    await this.audit.record({
      action: 'identity.user.deleted',
      targetType: 'user',
      targetId: userId,
      before: { status: user.status, hasEmail: user.email !== null, hasPhone: user.phone !== null },
      after: { status: 'DISABLED', hasEmail: false, hasPhone: false },
    });
    return families;
  }

  /** Déconnecte le compte de tous ses appareils, sans changer ses droits. */
  async revokeAllSessions(actor: Principal, userId: string): Promise<void> {
    const families = await this.revokeAllInTransaction(actor, userId);
    await this.support.afterCommit([userId], families);
  }

  @Transactional()
  private async revokeAllInTransaction(actor: Principal, userId: string): Promise<string[]> {
    await this.support.manageableUser(actor, userId);
    const families = await this.revokeSessions(userId);
    await this.audit.record({
      action: 'identity.user.sessions_revoked',
      targetType: 'user',
      targetId: userId,
      after: { sessions: families.length },
    });
    return families;
  }

  /** Révoque les jetons de renouvellement ; les familles servent à refuser aussi les jetons d'accès. */
  private async revokeSessions(userId: string): Promise<string[]> {
    const families = await this.identity.activeFamilies(userId);
    await this.identity.revokeAllSessions(userId, this.clock.now());
    return families;
  }

  private async reload(userId: string): Promise<AdminUserDto> {
    const user = await this.repository.findUser(userId);
    return toAdminUserDto(user!);
  }
}
