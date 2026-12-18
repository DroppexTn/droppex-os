# Droppex

Monorepo de la plateforme logistique interne Droppex : une API, deux applications web et une application mobile Livreur.

> Étape actuelle : **étape 0 « Fondations »** (DAT §18). L'API a la connexion, les rôles, les droits et les périmètres (module `identity`) et le référentiel géographique (module `geo` : 24 gouvernorats, délégations, 8 agences, circuits). Aucun flux colis encore.

## Prérequis

- **Node.js 26 (LTS)** : la version est fixée dans `.nvmrc` (`nvm use` ou `fnm use`).
- **pnpm 12** : `npm install -g pnpm@12` (la version exacte est fixée par `packageManager` dans `package.json`).
- **Docker Desktop** : services de développement.
- Pour l'application Livreur : l'application **Expo Go** sur un téléphone Android, ou un émulateur Android (Android Studio). Pour l'émulateur, la variable `ANDROID_HOME` doit pointer vers le SDK (sous Windows : `%LOCALAPPDATA%\Android\Sdk`), et ses dossiers `platform-tools` et `emulator` doivent être dans le `PATH`.

## Installation

```bash
pnpm install
pnpm infra:up          # crée infra/docker/.env (variables et clés locales) et démarre les services ; voir .env.example
pnpm db:migrate:dev    # crée les tables
pnpm db:seed           # charge les données de référence et le compte admin
```

`infra/docker/.env` contient aussi les clés du serveur (`JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `HMAC_KEY`, `DATA_ENCRYPTION_KEY`). Sur un fichier créé avant leur arrivée, `pnpm infra:up` les ajoute sans toucher aux valeurs existantes.

## Services de développement

```bash
pnpm infra:up         # démarre les services ; crée infra/docker/.env au premier lancement
pnpm db:migrate:dev   # applique les migrations et génère le client Prisma
pnpm db:seed          # données de référence et compte admin (relançable sans effet double)
pnpm infra:down       # arrête les services (les données sont conservées)
```

| Service | Adresse locale |
| --- | --- |
| PostgreSQL 18 | 127.0.0.1:5432 |
| pgAdmin | <http://localhost:5050> : `admin@example.com`, mot de passe = `POSTGRES_PASSWORD` |
| Redis 8 | 127.0.0.1:6379 |
| Stockage S3 (SeaweedFS) | <http://127.0.0.1:8333> |
| Faux serveur e-mail (Mailpit) | SMTP 127.0.0.1:1025, boîte <http://localhost:8025> |

Les identifiants sont dans `infra/docker/.env` (local, ignoré par git). Ils sont fixés à la première initialisation des volumes : si vous recréez ce fichier, PostgreSQL gardera l'ancien mot de passe.

## Données, compte admin et données de démo

`pnpm db:seed` charge, **dans tous les environnements** (production comprise) :

- les 24 gouvernorats et leurs **323 zones de livraison**, chacune avec son dépôt et son délai : la liste officielle Droppex, version corrigée (`docs/livraison-ste-corrige-format-original (1).xlsx`). Délais : heures (« 24h », « 24h/48h »), passages par semaine (« 2 fois/semaine », « 1 fois/2 semaines ») ou « Hors zone ». Une zone retirée de la liste est archivée ;
- les 8 agences Droppex (codes en nom complet : `SOUSSE`, `BOUZID`… ; gouvernorats aussi : `BEN_AROUS`), chaque zone étant rattachée à l'agence de son gouvernorat :

  | Code | Agence | Gouvernorats |
  | --- | --- | --- |
  | TUNIS | Agence Tunis | Bizerte, Tunis, Ben Arous, Manouba, Ariana |
  | SOUSSE | Agence Sousse (**hub central**) | Sousse, Zaghouan, Mahdia, Monastir, Kairouan |
  | JENDOUBA | Agence Jendouba | Jendouba, Béja, Le Kef, Siliana |
  | GAFSA | Agence Gafsa | Gafsa, Tozeur, Kébili |
  | MEDENINE | Agence Médenine | Médenine, Tataouine, Gabès |
  | BOUZID | Agence Bouzid | Kasserine, Bouzid |
  | NABEUL | Agence Nabeul | Nabeul |
  | SFAX | Agence Sfax | Sfax |

- les 23 rôles livrés et leurs droits (matrice Ops DS-08 §1 ; Super Admin : tout) ;
- un seul compte, **`admin@droppex.com`** (Super Admin, global, double authentification), mot de passe **`Admin123??`** (ou `SEED_DEFAULT_PASSWORD` si la variable est définie ; décisions n° 41 et 95).

**Données de démonstration** (jamais en production) : `pnpm db:seed:demo`, après `pnpm db:seed`, crée 45 circuits sur les 8 agences (les 323 délégations rattachées) et **119 comptes** du personnel et des livreurs, puis **500 comptes clients** (Lite et Pro, personnes physiques et sociétés, sur les 8 agences, chacun avec son Commercial, ses adresses de ramassage, ses pièces « spécimen » et son propriétaire qui se connecte avec son e-mail `…@droppex-demo.tn` ou son téléphone), même mot de passe que l'admin (relançable sans effet double ; liste complète : [`apps/api/prisma/seed/demo/users.json`](apps/api/prisma/seed/demo/users.json)) :

- dans **chacune des 8 agences** : un Chef Dépôt, un Magasinier, un Agent Dispatch, un Caissier d'agence, un Commercial, un Chauffeur Linehaul et **8 livreurs** ;
- un compte par rôle global :

  | Nom | E-mail | Rôle |
  | --- | --- | --- |
  | Leila Hammami | `leila.hammami@droppex.com` | Caissier général (siège) |
  | Ines Ben Ammar | `ines.benammar@droppex.com` | Finance / Comptabilité siège |
  | Mohamed Ali Dridi | `mohamedali.dridi@droppex.com` | Gestionnaire Parc |
  | Rim Bouazizi | `rim.bouazizi@droppex.com` | Superviseur SAV |
  | Nour Khelifi | `nour.khelifi@droppex.com` | Agent SAV |
  | Walid Ben Youssef | `walid.benyoussef@droppex.com` | Directeur Commercial |
  | Olfa Mejri | `olfa.mejri@droppex.com` | RH / DRH |

- par exemple, au hub de Sousse :

  | Nom | E-mail | Rôle |
  | --- | --- | --- |
  | Karim Ben Salah | `karim.bensalah@droppex.com` | Chef Dépôt |
  | Anis Mabrouk | `anis.mabrouk@droppex.com` | Magasinier / Agent de quai |
  | Asma Masmoudi | `asma.masmoudi@droppex.com` | Agent Dispatch |
  | Rami Mzoughi | `rami.mzoughi@droppex.com` | Caissier d'agence |
  | Nabil Nasri | `nabil.nasri@droppex.com` | Commercial |
  | Sami Ouni | `sami.ouni@droppex.com` | Chauffeur Linehaul |

Seule la matrice Ops est transcrite : les rôles hors Opérations et Super Admin se connectent, mais n'ont encore aucun droit. Les comptes marchands et Office viendront avec leurs modules.

**Première connexion**

- Super Admin, Finance, RH et Gestionnaire Parc : double authentification obligatoire par **code envoyé par e-mail** (décision n° 48 ; le SMS viendra plus tard). La connexion répond `MFA_REQUIRED` avec un `challengeToken` et l'adresse masquée ; un code à 6 chiffres part à l'adresse du compte (en développement, il arrive dans Mailpit : <http://localhost:8025>). `POST /api/v1/auth/mfa/verify` `{ "challengeToken", "code" }` termine la connexion ; `POST /api/v1/auth/mfa/resend` `{ "challengeToken" }` envoie un nouveau code.
- Changer le mot de passe : `POST /api/v1/auth/password` `{ "currentPassword", "newPassword" }` (8 caractères minimum, décision n° 100). Toutes les sessions du compte sont alors coupées.

> ⚠️ **Production** : ce mot de passe est public (il est dans le dépôt). Changer celui du compte admin dès la première connexion, ou définir `SEED_DEFAULT_PASSWORD` avant le premier seed. Le seed ne remplace jamais le mot de passe d'un compte existant (`docs/open-questions.md` n° 41).

Autre compte : `pnpm --filter @droppex/api user:create --email … --name … --role <CODE> --scope GLOBAL|BRANCH [--branch SOUSSE] [--mfa on|off]` (mot de passe saisi sur l'entrée standard). 2FA du compte : activée ou désactivée ; sans `--mfa`, activée si le rôle est sensible (décision n° 55).

Ensuite, comptes, rôles et droits se gèrent par l'API `/api/v1/admin` (décision n° 50, fonction `access`) : voir `/docs` et [apps/api/src/modules/identity/CLAUDE.md](apps/api/src/modules/identity/CLAUDE.md).

## Connexion à l'API

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"identifier":"karim.bensalah@droppex.com","password":"Admin123??"}'
# { "status": "AUTHENTICATED", "accessToken": "…", "expiresIn": 600 }

curl http://localhost:3000/api/v1/me -H 'authorization: Bearer <accessToken>'
```

- Toutes les routes sont sous `/api/v1` et demandent un jeton, sauf `/health`, la connexion et le renouvellement.
- Jeton d'accès de 10 minutes. Le jeton de renouvellement est posé dans le cookie `droppex_refresh` (web) ; l'application mobile l'obtient dans le corps avec l'en-tête `x-droppex-client: mobile`. `POST /api/v1/auth/refresh` en donne un nouveau à chaque usage ; rejouer un ancien jeton coupe toute la session.
- Erreurs au format `application/problem+json` avec un `code` stable (`AUTH_INVALID_CREDENTIALS`, `PERMISSION_DENIED`, `NOT_FOUND`…). Un objet hors du périmètre de l'utilisateur répond 404.
- Swagger : <http://localhost:3000/docs> (bouton **Authorize** pour coller le jeton).

## Tests

```bash
pnpm test       # unitaires
pnpm test:int   # avec les vrais services (pnpm infra:up d'abord)
```

Les tests d'intégration travaillent dans une base séparée (`droppex_test`), créée, migrée et remplie automatiquement : ils ne touchent jamais aux données de développement. Ils vérifient notamment chaque route protégée avec chacun des rôles livrés.

## Notifications FCM (application Livreur)

Une fois, dans la console Firebase (https://console.firebase.google.com) :

1. Créer un projet (Google Analytics inutile), puis **Ajouter une application Android** avec le nom de paquet `com.droppex.driver`.
2. Télécharger `google-services.json` dans `apps/driver/` (versionné : ce n'est pas un secret).
3. **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée.** Ranger ce fichier **hors du dépôt et hors de OneDrive** (ex. `C:\secrets\droppex-firebase-dev.json`) et ajouter `GOOGLE_APPLICATION_CREDENTIALS=<chemin>` dans `infra/docker/.env`. C'est un secret : ne jamais le partager ni le committer.
4. **Paramètres du projet → Cloud Messaging** : vérifier que l'API Firebase Cloud Messaging (V1) est activée.

Les notifications ne marchent pas dans Expo Go : installer un build de développement.

```bash
pnpm --filter @droppex/driver android:run         # build local (Android Studio), puis installation sur l'émulateur
pnpm --filter @droppex/driver android:dev-build   # ou build dans le cloud Expo (EAS), APK à installer
```

L'émulateur doit utiliser une image système « Google Play » pour recevoir les notifications.

## Pré-production

Voir [infra/docker/README.md](infra/docker/README.md).

## Applications

| Dossier           | Paquet                | Technologie                              | Port / cible |
| ----------------- | --------------------- | ---------------------------------------- | ------------ |
| `apps/api`        | `@droppex/api`        | NestJS 12 (TypeScript, ESM)              | 3000         |
| `apps/portal`     | `@droppex/portal`     | React 19 + Vite 8 (portail clients)      | 5173         |
| `apps/backoffice` | `@droppex/backoffice` | React 19 + Vite 8 (back-office personnel)| 5174         |
| `apps/driver`     | `@droppex/driver`     | React Native + Expo SDK 58, Expo Router  | Android d'abord |
| `packages/ui`     | `@droppex/ui`         | Composants shadcn/ui + thème Droppex     | —            |
| `packages/i18n`   | `@droppex/i18n`       | Traductions fr/en/ar, formats des montants et des dates | —     |

### Langues

| Application | Langues | Par défaut |
| --- | --- | --- |
| Portail | français, anglais, arabe (de droite à gauche) | français |
| Back-office | français, anglais | français |
| Application Livreur | français, anglais | français (toujours au premier lancement) |

Le choix est mémorisé sur l'appareil et dans le profil (`PATCH /api/v1/me/locale`, renvoyé par `GET /me`). Les traductions sont dans `packages/i18n/src/locales/` : le français fait foi, l'anglais et l'arabe sont à relire (`docs/open-questions.md` n° 46). L'API répond dans la langue d'`Accept-Language` (titres d'erreur traduits, `code` inchangé). Les SMS, WhatsApp, e-mails et PDF envoyés aux clients sont en français (décision n° 47). Tests : `pnpm --filter @droppex/i18n test`.

## Lancer

### Tout (api + portal + backoffice)

```bash
pnpm dev
```

- Documentation de l'API (Swagger) : <http://localhost:3000/docs>
- API : <http://localhost:3000/health> renvoie l'état de PostgreSQL, Redis et S3 (`pnpm infra:up` d'abord) ; routes métier sous <http://localhost:3000/api/v1>
- Portail : <http://localhost:5173>
- Back-office : <http://localhost:5174>

L'application Livreur n'est pas lancée par `pnpm dev` (Expo est interactif) : voir plus bas.

### Une seule application

```bash
pnpm --filter @droppex/api dev          # API HTTP (src/main.api.ts), rechargement à chaud
pnpm --filter @droppex/api dev:worker   # Worker (src/main.worker.ts), écrit "worker started"
pnpm --filter @droppex/portal dev
pnpm --filter @droppex/backoffice dev
```

### Application Livreur (Expo)

```bash
pnpm dev:driver                          # = expo start ; scanner le QR code avec Expo Go
pnpm --filter @droppex/driver android:run  # ouvre directement sur l'émulateur / l'appareil Android
```

### API en mode production

```bash
pnpm --filter @droppex/api build
pnpm --filter @droppex/api db:migrate:deploy   # migrations, sans en créer
node apps/api/dist/cli/seed.js                 # données et compte admin (voir plus haut)
pnpm --filter @droppex/api start          # node dist/main.api.js (variables d'environnement à fournir)
pnpm --filter @droppex/api start:worker   # node dist/main.worker.js
```

## Commandes racine

| Commande         | Effet                                                        |
| ---------------- | ------------------------------------------------------------ |
| `pnpm dev`       | Lance api, portal et backoffice en parallèle (Turborepo)     |
| `pnpm dev:driver`| Lance l'application Livreur (Expo)                           |
| `pnpm build`     | Build de toutes les applications (driver : export du bundle Android) |
| `pnpm typecheck` | Vérification TypeScript stricte de toutes les applications   |
| `pnpm lint`      | Lint (ESLint) de toutes les applications et des scripts de la racine (`lint:root`) |
| `pnpm format`    | Mise en forme (Prettier) de tout le dépôt ; `format:check` pour contrôler |
| `pnpm test` / `pnpm test:int` | Tests unitaires / d'intégration (base `droppex_test`) |
| `pnpm db:migrate:dev` | Applique les migrations et génère le client Prisma |
| `pnpm db:seed`   | Données de référence et compte admin (relançable) |
| `pnpm infra:up` / `infra:down` | Démarre / arrête les services de développement |

Chaque application expose aussi `dev`, `build`, `typecheck` et `lint`.

## Choix d'outillage

- **pnpm workspaces + Turborepo** : `dev` est persistante et sans cache ; `build`, `typecheck`, `lint` sont mises en cache.
- **TypeScript strict partout** : options communes dans `tsconfig.base.json`, étendu par chaque application.
  - `portal` et `backoffice` utilisent TypeScript 7 (modèle Vite officiel).
  - `api` et `driver` utilisent TypeScript 6.0 : c'est la version prise en charge par la CLI NestJS 12 et par Expo SDK 58.
- **ESLint + Prettier** (DAT §4, §17 ; `docs/open-questions.md` n° 3) : une seule configuration à la racine (`eslint.config.mjs`, `.prettierrc.json`), reprise par chaque application. Elle contient la règle `droppex/module-boundaries` : un module de `apps/api/src/modules/` n'importe d'un autre module que son dossier `public/` (DAT §6). typescript-eslint ne lit pas encore TypeScript 7 : la racine installe TypeScript 6.0 pour l'outillage. Prettier ignore `docs/` et les fichiers Markdown.
