# Module `identity` : connexion, rôles, droits, périmètres

Couche basse (DAT §5). Sources : DAT §7 « identity », §8, §9, §10, §11 ; matrice Ops DS-08 §1. **Toute modification demande une relecture sécurité et code (DAT §17).**

## Tables (schéma PostgreSQL `identity`, `ownership.json`)

`users`, `roles`, `role_permissions`, `user_roles`, `user_scopes`, `sessions`.
Écarts au DAT §7 : `users.mfa_enabled`, `users.auth_version` (version d'autorisation portée par le jeton), `users.display_name`, `roles.code` (seed idempotent), `roles.mfa_required`. Pas de clé étrangère vers `geo` : `user_scopes.scope_id` est vérifié par la façade du module concerné.
Plus tard : `pin_*` et `elevations` (étape 1, AV-06, OP-19), `devices` (App Livreur), `otp_challenges` (étape 5, AV-23), `api_keys` (`integrations`).

## Ce que le module fournit au socle

- `PRINCIPAL_RESOLVER` (`PrincipalResolverService`) : jeton → droits et périmètres, utilisé par `AuthGuard` (`core/auth`). Refuse si le compte est coupé, si `auth_version` a changé ou si la famille de jetons est révoquée.
- `IdentityRealtimeAuthenticator` : remplace `denyAllAuthenticator` dans `ApiModule` ; salles `user:{id}` et `branch:{id}` du périmètre.

## Routes (`/api/v1`)

| Route                                            | Accès                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`                               | public : e-mail ou téléphone + mot de passe (matricule : question n° 31)                                |
| `POST /auth/mfa/enroll`, `POST /auth/mfa/verify` | public, avec le jeton de défi renvoyé par la connexion                                                  |
| `POST /auth/refresh`                             | public : cookie `droppex_refresh` (web) ou corps avec l'en-tête `x-droppex-client: mobile`              |
| `POST /auth/password`                            | connecté : changer son mot de passe (actuel + nouveau, politique appliquée) ; coupe toutes ses sessions |
| `POST /auth/logout`                              | connecté : révoque la famille de jetons de la connexion                                                 |
| `PATCH /me/locale` | connecté : langue de l'interface `fr`, `en` ou `ar` (décision n° 45), colonne `users.locale` (fr par défaut), audit `identity.user.locale_changed` |
| `GET /me`                                        | connecté : profil, droits effectifs, périmètres                                                         |

## Règles (avec leurs sources)

- Jetons (décision n° 37) : accès JWT EdDSA, `identity.access_token_seconds` (10 min, DAT §10) ; renouvellement opaque, haché HMAC, changé à chaque usage, durée fixe de la famille (`identity.refresh_token_days`, provisoire). Réutilisation d'un ancien jeton = révocation de toute la famille, jetons d'accès compris (DAT §10).
- Droits effectifs = niveau le plus fort de tous les rôles (HIDDEN < READ < WRITE < APPROVE, DAT §17.6). Rôles livrés : `public/system-roles.ts` ; seule la matrice Ops (DS-08 §1, DAT §10.1) est chargée ; Super Admin = APPROVE partout ; les autres rôles n'ont **aucun droit** tant que leur matrice n'est pas relue.
- Catalogue des fonctions : `public/permissions.ts` (écart : devrait vivre dans `packages/contracts/permissions`). Un test refuse toute fonction hors catalogue et toute route protégée non couverte par la matrice (`test/permissions-matrix.int-spec.ts`).
- Double authentification TOTP obligatoire pour les rôles `mfa_required` : Super Admin, Finance, RH, Gestionnaire Parc (DAT §10). Le rôle « Access Management » n'existe pas encore (AV-39). Code à usage unique, essais limités (`identity.mfa_max_attempts`).
- Mots de passe : argon2id ; longueur minimale `identity.password_min_length` ; mots de passe courants refusés ; pas de rotation imposée (AV-36 ouverte) ; pas de vérification contre les fuites en ligne (à décider).
- Blocage progressif (question n° 33, valeurs provisoires) : compteurs Redis par empreinte d'identifiant et par IP ; durée doublée à chaque palier. Même réponse `AUTH_INVALID_CREDENTIALS` pour un identifiant inconnu, un compte coupé ou un mauvais mot de passe.
- Changer un rôle, un périmètre, le mot de passe ou le statut : incrémenter `auth_version` et appeler `PrincipalCache.invalidate` (DAT §10 « coupe les sessions »). `IdentityFacade.disableUser` le fait déjà.
- Audit : `identity.user.logged_in`, `login_failed`, `mfa_enabled`, `mfa_failed`, `logged_out`, `disabled`, `identity.session.reuse_detected`.

## Comptes par défaut

`src/cli/seed-reference.ts` `seedDefaultUsers` (appelé par `pnpm db:seed`, tous environnements, décision n° 41) : `admin@droppex.com` et un compte par rôle STAFF et DRIVER (`<code-du-rôle>@droppex.com`), hub SOUSSE pour les périmètres d'agence ; les livreurs (DRIVER) sont rattachés à SOUSSE, le livreur gardant aussi SELF. Mot de passe `Admin123??` ou `SEED_DEFAULT_PASSWORD`, sans contrôle de la politique (exception voulue). Un compte existant n'est jamais modifié.

## Outils

- `pnpm --filter @droppex/api user:create --email … --name … --role SUPER_ADMIN --scope GLOBAL` (mot de passe sur l'entrée standard) : premier compte et développement.
- L'administration des accès par l'API (`/admin/roles`, `/admin/users`…) attend **AV-39**.

## Pièges

- Jamais de mot de passe, secret TOTP, jeton ou adresse IP en clair dans les journaux, l'audit ou Redis : empreintes HMAC (`CryptoService.hmac`).
- `mfa_secret_enc` est chiffré AES-256-GCM (`DATA_ENCRYPTION_KEY`) ; les empreintes utilisent une autre clé (`HMAC_KEY`).
