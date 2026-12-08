# Droppex OS

Monorepo de la plateforme logistique interne Droppex : une API, deux applications web et une application mobile Livreur.

> Étape actuelle : **squelette uniquement**. Aucune logique métier, aucune table, aucune authentification.

## Prérequis

- **Node.js 26 (LTS)** : la version est fixée dans `.nvmrc` (`nvm use` ou `fnm use`).
- **pnpm 12** : `npm install -g pnpm@12` (la version exacte est fixée par `packageManager` dans `package.json`).
- **Docker Desktop** : services de développement.
- Pour l'application Livreur : l'application **Expo Go** sur un téléphone Android, ou un émulateur Android (Android Studio). Pour l'émulateur, la variable `ANDROID_HOME` doit pointer vers le SDK (sous Windows : `%LOCALAPPDATA%\Android\Sdk`), et ses dossiers `platform-tools` et `emulator` doivent être dans le `PATH`.

## Installation

```bash
pnpm install
pnpm infra:up          # crée infra/docker/.env (variables locales) et démarre les services ; voir .env.example
```

## Services de développement

```bash
pnpm infra:up         # démarre les services ; crée infra/docker/.env au premier lancement
pnpm db:migrate:dev   # applique les migrations et génère le client Prisma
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

## Tests

```bash
pnpm test       # unitaires
pnpm test:int   # avec les vrais services (pnpm infra:up d'abord)
```

## Notifications FCM (application Livreur)

Une fois, dans la console Firebase (https://console.firebase.google.com) :

1. Créer un projet (Google Analytics inutile), puis **Ajouter une application Android** avec le nom de paquet `com.droppex.driver`.
2. Télécharger `google-services.json` dans `apps/driver/` (versionné : ce n'est pas un secret).
3. **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée.** Ranger ce fichier **hors du dépôt et hors de OneDrive** (ex. `C:secretsdroppex-firebase-dev.json`) et ajouter `GOOGLE_APPLICATION_CREDENTIALS=<chemin>` dans `infra/docker/.env`. C'est un secret : ne jamais le partager ni le committer.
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
| `packages/`       | —                     | Paquets partagés (vide pour l'instant)   | —            |

## Lancer

### Tout (api + portal + backoffice)

```bash
pnpm dev
```

- Documentation de l'API (Swagger) : <http://localhost:3000/docs>
- API : <http://localhost:3000/health> renvoie l'état de PostgreSQL, Redis et S3 (`pnpm infra:up` d'abord)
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

Chaque application expose aussi `dev`, `build`, `typecheck` et `lint`.

## Choix d'outillage

- **pnpm workspaces + Turborepo** : `dev` est persistante et sans cache ; `build`, `typecheck`, `lint` sont mises en cache.
- **TypeScript strict partout** : options communes dans `tsconfig.base.json`, étendu par chaque application.
  - `portal` et `backoffice` utilisent TypeScript 7 (modèle Vite officiel).
  - `api` et `driver` utilisent TypeScript 6.0 : c'est la version prise en charge par la CLI NestJS 12 et par Expo SDK 58.
- **ESLint + Prettier** (DAT §4, §17 ; `docs/open-questions.md` n° 3) : une seule configuration à la racine (`eslint.config.mjs`, `.prettierrc.json`), reprise par chaque application. Elle contient la règle `droppex/module-boundaries` : un module de `apps/api/src/modules/` n'importe d'un autre module que son dossier `public/` (DAT §6). typescript-eslint ne lit pas encore TypeScript 7 : la racine installe TypeScript 6.0 pour l'outillage. Prettier ignore `docs/` et les fichiers Markdown.
