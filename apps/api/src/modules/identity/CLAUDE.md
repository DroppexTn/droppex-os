# Module `identity` : connexion, rôles, droits, périmètres

Couche basse (DAT §5). Sources : DAT §7 « identity », §8, §9, §10, §11 ; matrice Ops DS-08 §1. **Toute modification demande une relecture sécurité et code (DAT §17).**

## Tables (schéma PostgreSQL `identity`, `ownership.json`)

`users`, `roles`, `role_permissions`, `user_roles`, `user_scopes`, `sessions`.
Écarts au DAT §7 : pas de `users.mfa_secret_enc` (codes de connexion dans Redis, décision n° 48), `users.mfa_enabled` (2FA du compte, décision n° 55), `users.auth_version` (version d'autorisation portée par le jeton), `users.display_name`, `roles.code` (seed idempotent), `roles.mfa_required` (rôle sensible, décision n° 55), `roles.scope_kind` (type de périmètre imposé aux comptes, décision n° 59), `users.weak_password_allowed` (mots de passe faibles autorisés, décision n° 60), `users.deleted_at` (suppression douce, décision n° 61). Pas de clé étrangère vers `geo` : `user_scopes.scope_id` est vérifié par la façade du module concerné.
Plus tard : `pin_*` et `elevations` (étape 1, AV-06, OP-19), `devices` (App Livreur), `otp_challenges` (étape 5, AV-23), `api_keys` (`integrations`).

## Ce que le module fournit au socle

- `PRINCIPAL_RESOLVER` (`PrincipalResolverService`) : jeton → droits et périmètres, utilisé par `AuthGuard` (`core/auth`). Refuse si le compte est coupé, si `auth_version` a changé ou si la famille de jetons est révoquée.
- `IdentityRealtimeAuthenticator` : remplace `denyAllAuthenticator` dans `ApiModule` ; salles `user:{id}` et `branch:{id}` du périmètre.

## Routes (`/api/v1`)

| Route                                            | Accès                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`                               | public : e-mail ou téléphone + mot de passe (matricule : question n° 31)                                |
| `POST /auth/mfa/verify`, `POST /auth/mfa/resend` | public, avec le jeton de défi renvoyé par la connexion : saisir le code reçu par e-mail ; en demander un nouveau (l’ancien ne vaut plus rien) |
| `POST /auth/refresh`                             | public : cookie `droppex_refresh` (portail), `droppex_backoffice_refresh` (back-office) ou corps avec l'en-tête `x-droppex-client: mobile` |
| `POST /auth/password`                            | connecté : changer son mot de passe (actuel + nouveau, politique appliquée) ; coupe toutes ses sessions |
| `POST /auth/logout`                              | connecté : révoque la famille de jetons de la connexion                                                 |
| `PATCH /me/locale` | connecté : langue de l'interface `fr`, `en` ou `ar` (décision n° 45), colonne `users.locale` (fr par défaut), audit `identity.user.locale_changed` |
| `GET /me`                                        | connecté : profil, droits effectifs, périmètres                                                         |

### Administration des accès (`/admin`, décision n° 50, fonction `access`)

Comptes **STAFF** et **DRIVER** et leurs rôles seulement (marchands et Offices : `/team`, plus tard). Contrôleurs `api/admin-users.controller.ts` et `api/admin-roles.controller.ts`, schémas `api/admin.schemas.ts`, actions `application/admin/`, accès base `infrastructure/access-admin.repository.ts`.

| Route | Droit |
| --- | --- |
| `GET /admin/permissions` (catalogue et niveaux), `GET /admin/password-policy` (longueurs minimales, décision n° 60), `GET /admin/roles`, `GET /admin/roles/{id}` | `access:READ` |
| `POST /admin/roles`, `PATCH /admin/roles/{id}` (nom, droits partiels, `HIDDEN` retire ; `mfaRequired` refusé, décision n° 55), `DELETE /admin/roles/{id}?version=` | `access:APPROVE` |
| `GET /admin/users` (les plus récents d’abord ; filtres `q`, `status`, `audience`, `roleId`, `branchId` ; curseur `limit`, `cursor` → `nextCursor`), `GET /admin/users/{id}` | `access:READ` |
| `POST /admin/users`, `PUT /admin/users/{id}/roles`, `PUT /admin/users/{id}/scopes`, `PUT /admin/users/{id}/weak-password` (décision n° 60) | `access:APPROVE` |
| `PATCH /admin/users/{id}` (nom, e-mail, téléphone, langue), `PUT …/mfa`, `POST …/password`, `POST …/disable`, `POST …/enable`, `POST …/sessions/revoke`, `POST …/credentials` (décision n° 61), `DELETE /admin/users/{id}?version=` (suppression douce, décision n° 61) | `access:WRITE` (`mfaEnabled: false` : `APPROVE`) |

Toute modification porte la `version` lue (409 `VERSION_CONFLICT`). Périmètres attribuables : `GLOBAL`, `BRANCH` (agence active, vérifiée par `GeoFacade`) ; les autres : `422 SCOPE_TYPE_NOT_SUPPORTED`. `SELF` n'existe plus (décision n° 57) : `400 VALIDATION_FAILED`. Un livreur (DRIVER) a exactement une agence, ni global ni plusieurs (décision n° 58) : `422 DRIVER_SCOPE_SINGLE_BRANCH`.

**Périmètre imposé par les rôles (décision n° 59)** : `roles.scope_kind` = `GLOBAL` | `MULTI_BRANCH` | `SINGLE_BRANCH` (`null` pour MERCHANT et OFFICE) ; le périmètre d'un compte suit le plus large de ses rôles (`requiredScopeKind`, `scopeMatchesKind` de `domain/role-scope.ts`), vérifié dans `scopesToGrant` avant `SCOPE_EXCEEDS_OWN_SCOPE` : `422 SCOPE_NOT_ALLOWED_BY_ROLES` (`errors[0].code` = type attendu). `PUT /admin/users/{id}/roles` accepte `scopes` en option (rôles et périmètre dans la même transaction, audit `roles_changed` avec les périmètres). `scopeKind` de `POST /admin/roles` (défaut `SINGLE_BRANCH`) et `PATCH /admin/roles/{id}` : rôle DRIVER toujours `SINGLE_BRANCH` (`DRIVER_SCOPE_SINGLE_BRANCH`), Super Admin toujours `GLOBAL` (`ROLE_LOCKED`) ; changer le type d'un rôle ne modifie aucun compte. Catalogue des rôles livrés dans `public/system-roles.ts` (`scopeKind`).

## Règles (avec leurs sources)

- Accès et suppression (décision n° 61) : `POST /admin/users/{id}/credentials` génère un mot de passe provisoire (`domain/generate-password.ts`, `node:crypto`) et coupe les sessions ; `EMAIL` : `CredentialsMailer` (`application/admin/credentials-mailer.ts`, modèle `accessCredentials` de `emails.json`, lien `BACKOFFICE_URL` + `/login`) envoie **dans la transaction**, en dernier : un échec annule tout (`503 CREDENTIALS_EMAIL_FAILED`) ; sans e-mail `422 CREDENTIALS_EMAIL_MISSING` ; `COPY` renvoie `password` une seule fois (`Cache-Control: no-store`). `DELETE` : `status = DISABLED`, `deleted_at`, `email` et `phone` à null, sessions révoquées, dernier Super Admin vérifié ; `listUsers`, `findUser` et le décompte des Super Admin filtrent `deletedAt: null`.

- Jetons (décision n° 37) : accès JWT EdDSA, `identity.access_token_seconds` (10 min, DAT §10) ; renouvellement opaque, haché HMAC, changé à chaque usage, durée fixe de la famille, comptée depuis la connexion (`identity.refresh_token_days` : 7 jours pour tous, décision n° 51). Réutilisation d'un ancien jeton = révocation de toute la famille, jetons d'accès compris (DAT §10).
- Droits effectifs = niveau le plus fort de tous les rôles (HIDDEN < READ < WRITE < APPROVE, DAT §17.6). Rôles livrés : `public/system-roles.ts` ; seule la matrice Ops (DS-08 §1, DAT §10.1) est chargée ; Super Admin = APPROVE partout ; les autres rôles n'ont **aucun droit** tant que leur matrice n'est pas relue. Le seed ne fait que **créer** ce qui manque (rôle absent, ligne de droit absente au niveau livré, `HIDDEN` compris) : un rôle modifié par `/admin/roles` n'est jamais remplacé (décision n° 50).
- Catalogue des fonctions : `public/permissions.ts` (écart : devrait vivre dans `packages/contracts/permissions`). Un test refuse toute fonction hors catalogue et toute route protégée non couverte par la matrice (`test/permissions-matrix.int-spec.ts`).
- 2FA (décision n° 55) : **réglée sur le compte seulement**, `users.mfa_enabled` (activée ou désactivée), lue par `requiresMfa(user)` (connexion et `/me`, qui renvoie `mfaRequired`). À la création, `mfaEnabled` absent = **proposée selon la sensibilité des rôles** : `defaultMfaFor(roles)` (`domain/mfa-default.ts`), activée si un rôle est sensible (`roles.mfa_required`, DAT §10 ; rôles livrés sensibles : Super Admin, Caissier général, Finance, Gestionnaire Parc, Directeur Commercial, RH, décisions n° 41 et 56). La sensibilité **se règle sur le rôle** (décision n° 56) : `mfaRequired` de `POST /admin/roles` (non par défaut) et de `PATCH /admin/roles/{id}` (`access:APPROVE`, audit `identity.role.created` / `updated` avec avant et après) ; le Super Admin reste toujours sensible (`409 ROLE_LOCKED`). Elle ne fait que proposer la 2FA aux comptes créés ensuite : ni changer la sensibilité d'un rôle ni changer les rôles d'un compte ne change sa 2FA. Après la création : `PUT /admin/users/{id}/mfa` (désactiver : `APPROVE` ; activer : sessions coupées). **Méthode : code à 6 chiffres envoyé par e-mail (décision n° 48)**, pas de TOTP. La connexion répond `MFA_REQUIRED` avec `channel`, `destination` masquée et `challengeToken` ; `MfaCommand` (`application/mfa.command.ts`) envoie le code, `MfaCodeStore` le garde dans Redis (empreinte HMAC liée au défi, fin de validité, nombre d'envois ; scripts Lua atomiques), `EmailMfaChannel` écrit l'e-mail (textes `emails.json` de `@droppex/i18n`, langue de l'utilisateur). Code à usage unique, défi terminé après un code juste ; essais (`identity.mfa_max_attempts`, puis code révoqué), délai entre envois (`identity.mfa_resend_cooldown_seconds`), envois par défi (`identity.mfa_max_sends`), durées (`identity.mfa_code_seconds`, `identity.mfa_challenge_seconds`) : valeurs provisoires. Compte sans e-mail : `403 MFA_EMAIL_MISSING` ; serveur e-mail en panne : `503 MFA_DELIVERY_FAILED`, code retiré. **SMS plus tard** : écrire `SmsMfaChannel` (interface `MfaCodeChannel`, `mfa-channels.ts`) et la règle de choix dans `MfaChannels.pick` ; le jeton de défi porte déjà le canal.
- Application cliente (décision n° 52, `domain/client-apps.ts`) : en-tête `x-droppex-client` = `mobile` (jeton de renouvellement dans le corps), `backoffice` (cookie `droppex_backoffice_refresh`, **comptes STAFF seulement**), sinon portail. `audienceAllowed(app, audience)` est vérifié à la connexion (avant tout code, audit `login_failed` motif `AUDIENCE_NOT_ALLOWED`), au code de vérification et au renouvellement (famille révoquée) : `403 AUTH_STAFF_ONLY`.
- Mots de passe : argon2id ; longueur minimale `identity.password_min_length` (12) ; **mots de passe faibles autorisés sur le compte** (`users.weak_password_allowed`, décision n° 60 ; `evaluatePassword` de `domain/password-policy.ts`) : seule règle bloquante `identity.weak_password_min_length` (6 au minimum), le reste renvoyé en `passwordWarnings` (création, réinitialisation, changement par la personne) ; réglé à la création ou par `PUT /admin/users/{id}/weak-password` (`access:APPROVE`) ; pas de vérification contre les fuites en ligne (à décider).
- Blocage progressif (question n° 33, valeurs provisoires) : compteurs Redis par empreinte d'identifiant et par IP ; durée doublée à chaque palier. Même réponse `AUTH_INVALID_CREDENTIALS` pour un identifiant inconnu, un compte coupé ou un mauvais mot de passe.
- Changer un rôle, un périmètre, le mot de passe ou le statut : incrémenter `auth_version` et appeler `PrincipalCache.invalidate` (DAT §10 « coupe les sessions »). `IdentityFacade.disableUser` le fait déjà. Changer les droits d'un rôle incrémente `auth_version` de **tous ses titulaires** (`cutRightsOfRoleHolders`). Mot de passe donné par l'administrateur, compte coupé, sessions révoquées, 2FA activée sur le compte : sessions révoquées aussi (familles marquées dans Redis).
- Garde-fous de l'administration (décision n° 50 ; fonctions pures `domain/access-guards.ts`, contrôles `application/admin/access-admin.support.ts`) :
  1. personne ne donne plus que ses propres droits (`grantsBeyond`, `403 GRANT_EXCEEDS_OWN_RIGHTS`), ni un périmètre plus large que le sien (`scopesWithin`, `403 SCOPE_EXCEEDS_OWN_SCOPE`), ni n'agit sur un compte ou un rôle plus fort que lui ; un auteur sans GLOBAL ne voit que les comptes rattachés seulement à ses agences (`canManageUser`, sinon 404) ;
  2. jamais sur son propre compte (`403 ACCESS_SELF_FORBIDDEN`) ;
  3. toujours au moins un Super Admin actif à périmètre global : vérifié dans la transaction **après** le changement, sous verrou de la ligne du rôle (`409 LAST_SUPER_ADMIN`) ; droits et sensibilité du rôle `SUPER_ADMIN` non modifiables (`409 ROLE_LOCKED`) ;
  4. désactiver la 2FA d'un compte demande `access:APPROVE` (`403 MFA_DISABLE_REQUIRES_APPROVAL`) ; compte sans e-mail à 2FA activée : `422 MFA_EMAIL_REQUIRED`.
  Autres : `ROLE_NOT_FOUND`, `ROLE_AUDIENCE_MISMATCH` (rôle d'un autre public), `UNKNOWN_FEATURE`, `ROLE_NAME_TAKEN` (sans casse, contrôle applicatif), `ROLE_SYSTEM` (rôle livré jamais supprimé), `ROLE_IN_USE`, `USER_IDENTIFIER_TAKEN`, `USER_IDENTIFIER_REQUIRED`.
- Audit : administration `identity.user.created`, `updated`, `roles_changed`, `weak_password_changed`, `scopes_changed`, `mfa_changed`, `password_reset`, `credentials_issued`, `deleted`, `disabled`, `enabled`, `sessions_revoked`, `identity.role.created`, `updated`, `deleted` (jamais d'adresse, de téléphone ni de mot de passe : `hasEmail`, `hasPhone`) ; `identity.user.logged_in` (`method` : `password` ou `password+email_code`), `login_failed`, `mfa_code_sent` et `mfa_failed` (canal seulement, jamais l'adresse ni le code), `logged_out`, `disabled`, `identity.session.reuse_detected`.

## Comptes par défaut

`src/cli/seed-reference.ts` `seedDefaultUsers` (appelé par `pnpm db:seed`, tous environnements, décision n° 41) : `admin@droppex.com` et un compte par rôle STAFF et DRIVER (`<code-du-rôle>@droppex.com`), hub SOUSSE pour les périmètres d'agence ; les livreurs (DRIVER) sont rattachés à SOUSSE. Mot de passe `Admin123??` ou `SEED_DEFAULT_PASSWORD`, sans contrôle de la politique (exception voulue). 2FA activée pour les rôles sensibles (`defaultMfaFor`). Un compte existant n'est jamais modifié.

## Outils

- `pnpm --filter @droppex/api user:create --email … --name … --role SUPER_ADMIN --scope GLOBAL` (mot de passe sur l'entrée standard) : premier compte et développement. Option `--mfa on|off` (décision n° 55 ; sans l'option : selon la sensibilité du rôle enregistré) ; `--email` obligatoire si la 2FA est activée ; avertissement si `off` pour un rôle sensible ; audit `identity.user.created` avec `mfaEnabled` et `mfaProposed`.
- L'administration des accès passe par l'API `/admin` (décision n° 50), avec ses écrans dans le back-office (`apps/backoffice/src/features/admin/`). Le lien avec la fiche employé viendra avec `hr` (DAT §8 `POST /employees/{id}/user`).

## Pièges

- Jamais de mot de passe, code de connexion, jeton ou adresse IP en clair dans les journaux, l'audit ou Redis : empreintes HMAC (`CryptoService.hmac`).
- Les colonnes `*_enc` sont chiffrées AES-256-GCM (`DATA_ENCRYPTION_KEY`) ; les empreintes utilisent une autre clé (`HMAC_KEY`).
- L'e-mail du code part **directement** par SMTP (`MailSender`, `core/mail`), jamais par la file `notifications` : le code ne doit pas attendre en clair dans une tâche BullMQ (écart au DAT §9, décision n° 48). Tests : `MAIL_TRANSPORT` remplacé par `TestMailbox` (`test/helpers.ts`).
