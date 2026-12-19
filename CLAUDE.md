# CLAUDE.md

## Projet

Droppex : plateforme logistique interne (Tunisie), conçue pour 10 000 colis/jour, 500 utilisateurs internes et 180 véhicules.
Monorepo pnpm workspaces + Turborepo, Node.js 26 LTS, TypeScript strict partout.

**État actuel : étape 0 « Fondations » en cours (DAT §18)**. En place : les modules serveur `identity` (connexion e-mail ou téléphone + mot de passe, double authentification par code envoyé par e-mail (décision n° 48 ; SMS plus tard), jetons EdDSA, rôles livrés, droits à 4 niveaux, périmètres, administration des comptes, rôles et droits par `/admin` (décision n° 50)) et `geo` (24 gouvernorats, délégations, agences, circuits), le module `accounts` (comptes clients Lite et Pro : création avec l'adresse de ramassage et le propriétaire `MERCHANT`, accès par e-mail avec le lien du portail ou par copie, fiche, statut, suppression douce, routes `/accounts`, fonction `accounts` ; **boutiques (sous-comptes) des comptes Pro** : nom commercial et logo, gérées par le gérant seul depuis le portail (`/sub-accounts`, fonction `pro.shops`), lues par le personnel sur `/accounts/{id}/sub-accounts`, gelées en Lite, décisions n° 104, 105 et 108 ; écrans du back-office `/accounts` avec les onglets « Boutiques » et « Équipe » en lecture seule (décision n° 108) ; code postal retiré du formulaire du compte (décision n° 109) ; voir `apps/api/src/modules/accounts/CLAUDE.md` ; **équipe du compte Pro** : collaborateurs créés par le gérant depuis le portail avec un profil livré et leurs boutiques affectées, routes `/team` du module `identity` (fonction `pro.team`), lecture par le personnel sur `GET /accounts/{id}/team`, décisions n° 106 et 107) le module serveur `shipments` lot 1 (décision n° 110, premier pas de l'étape 1 du DAT §18 : brouillons de colis EXCR du portail — création, modification, suppression douce, liste, fiche et frise `parcel_events`, Smart Paste, auto-complétion par téléphone, champs Pro avancés de l'étape 5 avec les droits de l'équipe Pro, décisions n° 111 à 114 ; routes `/parcels`, fonction `parcels` ; écrans du portail « Créer colis » et « Gestion des colis » ; **bordereaux PDF** d'un ou plusieurs colis (A4, A4 éco 2 ou 4 par page, « Enregistrer et imprimer », pastille « Imprimé », routes `/labels`, fonction `labels`, décisions n° 117 à 120) produits par Chromium dans le worker lourd (`core/documents`) ; demande de Pick-up au lot 2) avec le socle `core/` (garde des droits, périmètre, problem+json, validation Zod, transaction nestjs-cls, audit, paramètres), Prisma 7 (schémas `platform`, `geo`, `identity`, `accounts`, `shipments`), l'API et le worker branchés à PostgreSQL, Redis et S3 (`apps/api/src/core/`), Swagger (`/docs`), BullMQ (les sept files du DAT §9 et les tâches programmées `@ScheduledTask` du worker ; un même code pour le worker critique et le worker lourd, choisis par `WORKER_QUEUES`), l'outbox (`core/events` : événements publiés dans la transaction de l'action, relayés par le worker critique, traités une seule fois par consommateur ; premier usage : les écrans des comptes clients mis à jour en direct), l'anti-doublon des requêtes (`core/idempotency` : en-tête `Idempotency-Key`, `@Idempotent`, d'abord sur `POST /accounts`), l'envoi d'e-mails par SMTP (`core/mail`, Mailpit en développement), le socle temps réel Socket.IO (connexion par jeton d'accès, salles attribuées selon le périmètre ; clients prêts dans les trois applications), Docker Compose de développement et de pré-production (`infra/docker/`), Vitest dans l'API et le back-office, le client d'API généré par Orval (`packages/api-client`, depuis l'export OpenAPI de l'API), les écrans du back-office pour toute l'API existante (connexion avec code par e-mail, compte, comptes, rôles et droits, référentiel géographique, circuits, comptes clients ; voir `apps/backoffice/CLAUDE.md`), la coquille du portail des clients avec la connexion, le tableau de bord « bientôt disponible », Mon compte , « Mes boutiques » et « Mon équipe » (fonctions Pro, verrouillées 🔒 PRO chez Lite ; mêmes mécanismes que le back-office, recopiés et adaptés au client ; voir `apps/portal/CLAUDE.md`), la bibliothèque UI `packages/ui` (shadcn/ui sur Radix + Tailwind v4, thème Droppex) branchée dans portal et backoffice, l'UI de l'app Livreur (Uniwind + react-native-reusables, même thème), les langues (décision n° 45 : portal fr/en/ar, backoffice fr/en, driver fr/en, fr par défaut) avec `packages/i18n` et i18next dans les trois applications, ESLint + Prettier. Ne pas ajouter la CI ou une autre brique du stack cible sans demande explicite.

## Sources de vérité (à lire avant de coder)

| Document | Rôle | Emplacement |
| --- | --- | --- |
| **SFD** : 10 cahiers fonctionnels officiels V5.0 (DS-01 à DS-10) | **Quoi** : fonctionnalités, écrans, règles métier (RG-…), formules (F-…), états | [docs/spec/](docs/spec/README.md) — **lecture seule, ne jamais modifier** |
| **DAT** : cahier des charges technique V5 (v1.1 du 08/12/2026, intègre la validation avec recommandations du maître d'ouvrage ; à confirmer) | **Comment** : architecture, modules, données, API, sécurité, conventions, étapes, ambiguïtés | [docs/technical/cahier-technique-v5.md](docs/technical/cahier-technique-v5.md) (sommaire : [docs/technical/README.md](docs/technical/README.md)) |
| Questions ouvertes et décisions | Ce qui n'est pas tranché ou a été décidé depuis | [docs/open-questions.md](docs/open-questions.md) |

- Le métier vient des SFD ; le DAT n'en ajoute ni n'en retire rien. Si le DAT et un SFD divergent sur le métier, c'est le SFD qui fait foi, et l'écart va dans `docs/open-questions.md`.
- Les SFD se contredisent sur quelques points (DAT §21) et 60 points sont recensés (OP-01..OP-21, AV-01..AV-39, DAT §20), dont 8 décidés et OP-06 en partie. **Ne jamais coder une « proposition par défaut » du DAT tant qu'elle n'est pas validée** dans `docs/open-questions.md`.
- Les renvois « §x.y » du DAT visent le *Cahier unifié V5.0*, non fourni : retrouver le passage dans le SFD concerné (correspondance dans [docs/spec/README.md](docs/spec/README.md)).
- Le DAT et les SFD sont gros : ne lire que la section utile (voir le tableau ci-dessous et les en-têtes `##`).

### Quel document pour quelle tâche

| Tâche | À lire |
| --- | --- |
| États du colis, codes, préfixes (S…, L…, R…, P…), abréviations | DS-01 (importé plus bas), DAT §12 « Cycle de vie du colis » |
| Architecture, découpage en modules, qui appelle qui | DAT §3, §5, §6 |
| Nouvelle table / migration | DAT §7 + SFD du module |
| Nouvelle route d'API | DAT §8, §10 (droits) + SFD du module |
| Temps réel, tâches de fond, règles horaires (heure de Tunisie) | DAT §9 |
| Argent, grand livre, débrief, transactions, hors réseau | DAT §12 + DS-08 (débrief) / DS-07 (finance) |
| Web (portal, backoffice) | DAT §13 + SFD de l'écran + [guide UI/UX](docs/ui-ux/README.md) |
| Application Livreur | DAT §14 + DS-06 |
| Performance, infra, déploiement | DAT §15, §16 |
| Conventions, organisation, méthode Claude Code | DAT §17 |
| Ordre de développement, étape en cours | DAT §18 |
| Tests | DAT §19 |

## Les 8 règles d'or (DAT §1)

1. **Un seul module change l'état d'un colis** (`shipments`). Chaque changement est tracé dans `parcel_events`.
2. **L'argent est tenu dans un grand livre comptable**, sans jamais effacer d'écriture. Montants en millimes entiers (1 DT = 1 000).
3. **Une action métier = une transaction PostgreSQL.**
4. **Les réactions (SMS, alertes, écrans) passent par des événements** enregistrés dans la même transaction (outbox), donc jamais perdus.
5. **Le livreur travaille sans réseau** grâce à une file d'actions chiffrée, revérifiée par le serveur.
6. **Les droits sont vérifiés par le serveur** : fonction × niveau (Masqué, Lecture, Édition, Validation) × périmètre (agence, compte, Office ; « soi-même » retiré, décision n° 57).
7. **Toutes les valeurs « ex. » des cahiers sont des paramètres** modifiables, jamais écrites en dur.
8. **Les formats de données sont écrits une seule fois** (Zod) et partagés entre serveur, web et mobile.

## Carte des applications

| Dossier | Paquet | Aujourd'hui | Cible (DAT) | SFD principaux |
| --- | --- | --- | --- | --- |
| `apps/api` | `@droppex/api` | NestJS 12, ESM ; `src/main.api.ts` (port 3000, `/health`, routes sous `/api/v1`), `src/main.worker.ts` ; modules `identity`, `geo` et `accounts` | Monolithe modulaire : 18 modules métier + platform (§5, §6) | tous |
| `apps/portal` | `@droppex/portal` | React + Vite, port 5173 ; connexion (e-mail ou téléphone, code par e-mail), coquille, tableau de bord « bientôt disponible » avec l'offre du compte, Mon compte (verrou PIN, mot de passe, langue fr/en/ar), notifications, « Mes boutiques » du gérant Pro (DS-04 §10, décision n° 104) et « Mon équipe » (DS-04 §3, décisions n° 106 et 107), verrouillées 🔒 PRO chez Lite ; « Créer colis » et « Gestion des colis » (DS-03 §4 et §5, lot 1 des colis, décision n° 110) ; réservé aux comptes `MERCHANT` et `OFFICE` (question n° 103) | Dropship Lite, Pro Sender, Droppex Office (§13) | DS-03, DS-04, DS-05 |
| `apps/backoffice` | `@droppex/backoffice` | React + Vite, port 5174 ; connexion, compte, administration des accès, référentiel géographique, circuits et comptes clients (TanStack Query, React Router, Zustand, React Hook Form, TanStack Table) | Personnel siège et agences, postes du dépôt (§13) | DS-02, DS-07, DS-08, DS-09, DS-10 |
| `apps/driver` | `@droppex/driver` | Expo SDK 58 + Expo Router, Android d'abord ; UI Uniwind + react-native-reusables, thème Droppex (`global.css`) | Application Livreur hors réseau (§14) | DS-06 |
| `packages/ui` | `@droppex/ui` | shadcn/ui (Radix) + Tailwind v4, 32 composants de base, thème Droppex (orange `#EA580C`, Inter / JetBrains Mono) | Composants communs aux deux sites, champ de scan, lecteur de sons (§17) | — |
| `packages/i18n` | `@droppex/i18n` | Langues de chaque application, traductions fr/en/ar (le français fait foi), formats des montants et des dates (heure de Tunisie) ; lu aussi par l'API pour les titres d'erreur | Traductions et formats (§17) | — |
| `packages/api-client` | `@droppex/api-client` | Fonctions, hooks TanStack Query et schémas Zod générés par Orval depuis `openapi.json` ; renouvellement du jeton, lecture de problem+json | Client d'API des sites (§13, §17) | — |
| `packages/` (autres) | — | absents | `contracts`, `domain`, `config` (§17) | — |

Chaque application a son propre `CLAUDE.md`.

## Modules serveur cibles (DAT §5)

`identity`, `accounts`, `crm`, `geo`, `shipments` (seule machine à états du colis), `pickup`, `hub`, `lastmile`, `debrief`, `returns`, `offices`, `finance`, `care` (SAV), `fleet`, `hr`, `notifications`, `integrations`, `control-tower`, et `platform` (audit, documents, settings).
Chaque module possède ses tables ; un autre module ne l'appelle que par son dossier `public/` (façade) ou réagit à ses événements ; jamais de dépendance en boucle (graphe en DAT §5).

## Stack cible (DAT §4), à introduire étape par étape

Web : React, Vite, TanStack Query, Zustand, shadcn/ui + Tailwind, React Router, React Hook Form, TanStack Table, Recharts, i18next. Serveur : NestJS, Prisma, PostgreSQL (+ pg_trgm), Redis, BullMQ, Socket.IO. Contrats : Zod + Orval. Mobile : Expo, FCM, expo-sqlite + SQLCipher, react-native-vision-camera, expo-location. Autres : S3, Chromium (PDF), ExcelJS, MapLibre, Sentry, pino, Prometheus/Grafana, Docker Compose + Nginx. RabbitMQ n'est pas retenu.

## Écarts connus entre le squelette et le DAT

- Lint et mise en forme : ESLint + Prettier configurés une seule fois à la racine (`eslint.config.mjs`, `.prettierrc.json`) et non dans `packages/config` comme le prévoit le DAT §17.
- `apps/api/src/api.module.ts` + `worker.module.ts` au lieu du `app.module.ts` du DAT §6.
- Thème UI : `cn()` vient du paquet `cn` (shadcn-ui/cn) et non de clsx + tailwind-merge comme dans le guide.
- Les autres paquets partagés (`contracts`, `domain`, `config`), `.claude/rules`, `agents`, hooks, les skills propres au projet et Maestro (tests mobiles de `e2e/`, DAT §17) n'existent pas encore ; `infra/` n'a pas encore le Compose de production.
- Le client d'API est généré depuis l'export OpenAPI de l'API (`packages/api-client/openapi.json`) et non depuis `packages/contracts`, qui n'existe pas encore.
- Catalogue des fonctions de droits et rôles livrés dans `apps/api/src/modules/identity/public/` et non dans `packages/contracts/permissions` (DAT §10) ; colonnes ajoutées au DAT §7 (`users.auth_version`, `users.mfa_enabled`, `users.display_name`, `roles.code`, `roles.mfa_required`). 2FA réglée sur le compte seulement, proposée à la création selon la sensibilité des rôles (`roles.mfa_required`, décision n° 55), réglable sur le rôle (Standard ou Sensible, Super Admin toujours sensible ; décision n° 56).
- Périmètre `SELF` (« soi-même ») retiré du type `ScopeType`, de l'API et du back-office (décision n° 57, écart au DAT §1, §7, §10).
- Colonne `roles.scope_kind` : chaque rôle impose le type de périmètre de ses comptes (Global, plusieurs agences, une seule agence ; le plus large s'applique ; décision n° 59, écart au DAT §7, §10).
- Colonnes `users.screen_lock_enabled` et `users.screen_lock_idle_minutes` : verrouillage de l’écran par PIN personnel de 4 chiffres, désactivé par défaut, réglé par la personne dans Mon compte ; le verrou ne coupe ni le jeton ni la session, trop de PIN faux ferment la session (décision n° 101, écart au DAT §7 ; `pin_hash` et `pin_attempts` sont ceux du DAT).
- Colonne `users.deleted_at` : suppression douce d’un compte (e-mail et téléphone libérés) ; accès envoyés par e-mail ou copiés depuis la fiche (mot de passe provisoire généré par le serveur, e-mail direct par SMTP ; décision n° 61, écart au DAT §7, §9).
- Colonne `roles.deleted_at` : suppression douce d’un rôle, ligne et droits gardés (décision n° 67, écart au DAT §7).
- Colonne `branches.deleted_at` : suppression douce d’une agence inutilisée, code libéré (`branches.code` remis à vide), refus `BRANCH_IN_USE` s’il reste un circuit actif ou un compte rattaché ; comptes lus par le port `BRANCH_ACCOUNT_USAGE` fourni par `identity` (décision n° 68, écart au DAT §7).
- Fichiers (décisions n° 88 et 89) : images des pièces légales du compte client (`CIN`, `PATENTE_RNE`, obligatoires selon le type fiscal) envoyées **par l'API** en `multipart/form-data`, contrôlées et réencodées par `core/files` puis rangées dans S3, au lieu du lien d'envoi temporaire direct vers S3 (écart au DAT §8 et §11) ; table `platform.files` (DAT §7) et `accounts.account_documents`.
- Colonne `circuits.deleted_at` à la place de `circuits.archived_at` : suppression douce d’un circuit (`DELETE /circuits/{id}`, délégations détachées, code libéré), archivage des circuits retiré (décision n° 69, écart au DAT §7 et §8).
- Module `accounts` (droits : Commercial Édition, Directeur Commercial et Super Admin Validation, décision n° 86 ; adresse de ramassage obligatoire à la création, décision n° 87 ; commercial responsable `sales_rep_id` : le Commercial ne voit que son portefeuille dans ses agences, le choix ou le changement du responsable demande Validation, décision n° 93 qui remplace la n° 85 ; garde `BRANCH_HAS_CLIENT_ACCOUNTS` par le port `BRANCH_CLIENT_ACCOUNT_USAGE`, décision n° 68) : `pickup_addresses` sans `branch_id` (agence déduite du circuit de la délégation, décision n° 65), `accounts.status` limité à `ACTIVE` / `DISABLED` (décision n° 79), colonnes `birth_date` et `product_nature` ajoutées (OP-07, décision n° 74), contraintes `CHECK` des pièces légales (CIN et date de naissance pour une personne physique, RNE pour une personne morale, décision n° 73) et des coûts ; CIN et RIB en clair, sans chiffrement (décision n° 80, écart au DAT §7 et §11) ; pas de table `tariffs` : coût de livraison et coût de retour sur le compte (décision n° 81), plus les suppléments de taille Moyen et Grand ajoutés au coût de base, la taille de colis par défaut étant retirée (décision n° 99) ; colonne `prepaid_balance` (nombre de livraisons du Pack Prépayé, obligatoire en `PREPAID`, décision n° 97) ; e-mail facultatif (connexion par le téléphone 1 et accès copiés sans e-mail, décision n° 98) ; colonnes `payout_method` (espèces ou virement, décision n° 82 ; en virement, RIB de 20 chiffres à la clé vérifiée et copie du RIB obligatoires, pièce `RIB` de `account_documents`, décision n° 91) et `social_links` (liens de réseaux sociaux en tableau JSON, décision n° 83) et `note` (texte libre facultatif, décision n° 84) ajoutées ; écarts au DAT §7.
- Sous-comptes (décisions n° 104 et 105) : table `accounts.sub_accounts` du DAT §7 livrée à l’étape 0 (nom commercial, `logo_file_id` vers `platform.files`, usage `SUB_ACCOUNT_LOGO`, `deleted_at`), sans `pickup_addresses.sub_account_id` ni affectation des membres par écran (le périmètre `SUB_ACCOUNT` est déjà honoré par le serveur) ; fonction `pro.shops` ajoutée au catalogue (DAT §10) ; message temps réel dans la salle `account:{id}` du périmètre et non `subaccount:{id}` (DAT §9) ; paramètre `accounts.logo_max_bytes`.
- Équipe Pro (décisions n° 106 et 107) : la fonction `pro.team` du DAT §10 n’est portée que par le rôle livré `PRO_GERANT` (Validation) ; routes `/team/users` et `/team/roles` (lecture des quatre profils livrés seulement, pas de rôles personnalisés : écart provisoire au DAT §8) dans le module `identity`, sans table nouvelle ; Magasinier affecté par boutique faute d’entrepôts (DS-04 §10.2) ; `GET /accounts/{id}/team` en lecture pour le personnel ; port `CLIENT_ACCOUNT_SUMMARY` élargi (`activeSubAccountIds`).
- Module `shipments` lot 1 (décisions n° 110 à 114) : `parcel_events` sans partitionnement mensuel (écart au DAT §7, à faire quand le volume le demandera) ; `dest_branch_id` nul quand la délégation n'a pas de circuit (question n° 115) ; paramètre `shipments.insurance_fee_millimes` (10 000, DS-03 §4.2) ; les champs Pro du colis et la fonction `parcels` des profils d'équipe avancent sur l'étape 5 du DAT §18 (cadrage du 19/12/2026).
- Bordereaux (décisions n° 117 à 120) : colonnes `parcels.label_printed_at` et `label_print_count` et table `shipments.label_batches` (écart au DAT §7) ; contenu ajouté aux SFD (bloc « Transporteur Droppex », cases de tentatives, mention de casse, code de l'agence de destination ; paramètres `shipments.labels_carrier` et `shipments.labels_disclaimer` à faire confirmer) ; `core/documents` (Chromium par `playwright-core`, bwip-js, polices incluses) au lieu du module `platform/documents` du DAT §5 ; Chromium installé dans l'image Docker (`CHROMIUM_PATH`, bac à sable coupé par `CHROMIUM_NO_SANDBOX`) ; PDF rangé par `FilesService.storeGenerated` et lu à travers l'API, comme les pièces (décision n° 89) ; étiquettes thermiques à l'étape 5.
- Anti-doublon : réponse enregistrée juste après l'action, dans une écriture à part, et non dans sa transaction ; une clé abandonnée plus de 2 minutes est reprise. Réponses enregistrées chiffrées (`response_body_enc`, `locked_at` ajoutés au DAT §7 `idempotency_keys`).
- Pagination numérotée (`?page=&pageSize=`, réponse `{ items, page, pageSize, total }`, 25 lignes par défaut ; `core/http/pagination.ts`, `TablePagination` du back-office) au lieu du curseur du DAT §7 et §8 (décision n° 96) : comptes clients et comptes du personnel par l’API, rôles et circuits découpés dans le navigateur (`useLocalPage`), les autres listes en les reprenant.
- Table `delegations` sans lien direct vers l'agence ni délai (décision n° 65, écart au DAT §7) : l'agence d'une délégation est celle de son circuit (`default_circuit_id`), le délai vient de la zone A/B/C du circuit (DS-02 §2.1) ; délégations d'un circuit par `PUT /circuits/{id}/delegations`, ou circuit d'une délégation par `PUT /geo/delegations/{id}/circuit` (décision n° 66).
- Mots de passe (décision n° 100, écart au DAT §10 et §11) : longueur minimale `identity.password_min_length` de 8 caractères (et non 12) ; mots de passe générés de 8 caractères, minuscules et chiffres seulement (`generate-password.ts` de l’API et du back-office).
- Connexion par matricule absente (question n° 31). Comptes, rôles et droits gérés par l'API `/admin` (décision n° 50, fonction `access`, écrans du back-office sous `/admin`) ; compte de départ créé par le seed (`admin@droppex.com` seul, mot de passe `Admin123??`, décisions n° 41 et 95), comptes du personnel par `pnpm db:seed:demo` (hors production) ou par `user:create`.

## Commandes

- `pnpm install`
- `pnpm dev` (api + portal + backoffice), `pnpm dev:driver` (Expo) ; le worker se lance à part : `pnpm --filter @droppex/api dev:worker` (outbox, temps réel, PDF des bordereaux : sans lui, un lot de bordereaux reste en préparation)
- `pnpm build`, `pnpm typecheck`, `pnpm lint` (ESLint), `pnpm format` / `pnpm format:check` (Prettier)
- `pnpm infra:up` / `pnpm infra:down` : PostgreSQL, Redis, S3, faux e-mail (Docker)
- `pnpm test` (unitaires, dont le back-office : Vitest + Testing Library + MSW), `pnpm test:int` (demande `pnpm infra:up`)
- `pnpm e2e` : parcours du back-office et du portail dans Chromium (Playwright) à 1440, 768 et 375 px (demande `pnpm infra:up` ; base `<base>_e2e` recréée, API et sites de test lancés seuls, voir [e2e/CLAUDE.md](e2e/CLAUDE.md)) ; `pnpm --filter @droppex/e2e e2e:report` pour le rapport
- `pnpm staging:env` / `staging:up` / `staging:down` : voir [infra/docker/README.md](infra/docker/README.md)
- `pnpm db:migrate:dev` (migrations), `pnpm db:seed` (données de référence), `pnpm db:seed:demo` (données de démonstration, jamais en production, après `db:seed` : aujourd'hui 45 circuits sur les 8 agences et les 323 délégations rattachées, puis 119 comptes : par agence un compte par rôle d'agence et 8 livreurs, un compte par rôle global (décision n° 95), puis 500 comptes clients avec propriétaire, adresses et pièces « spécimen » dans S3, enfin pour chaque compte Pro 10 boutiques (8 avec logo) et un collaborateur par profil (Confirmateur, Magasinier, Agent SAV, Comptable ; décisions n° 104 et 106) ; idempotent), `pnpm generate` (client Prisma et client d'API Orval) ; après un changement de route ou de schéma de l'API : `pnpm --filter @droppex/api openapi:export` puis `pnpm generate`
- `pnpm --filter @droppex/api user:create --email … --name … --role <CODE> --scope GLOBAL|BRANCH [--branch <code>]` (mot de passe sur l'entrée standard)
- Une seule app : `pnpm --filter @droppex/<nom> <script>`

## Conventions de nommage (DAT §17)

| Élément | Convention | Exemple |
| --- | --- | --- |
| Fichiers et dossiers | kebab-case | `transition-parcel.command.ts` |
| Classes, types, composants React | PascalCase | `ParcelStateMachine` |
| Variables et fonctions | camelCase | `codMillimes` |
| Tables et colonnes PostgreSQL | snake_case, tables au pluriel | `parcel_events.occurred_at` |
| Champs JSON de l'API | camelCase | `deliveryFeeMillimes` |
| Routes de l'API | kebab-case, pluriel, verbes pour les actions | `POST /runsheets/{ref}/validate` |
| Événements | `module.objet.action_au_passé` | `debrief.runsheet.closed` |
| Fonctions de droits | `module.fonction` | `ops.debrief.financial` |
| Codes d'erreur | MAJUSCULES_AVEC_TIRETS_BAS | `RUNSHEET_BLOCKED_VEHICLE_IN_MAINTENANCE` |
| Codes métier | ceux des cahiers, jamais traduits | `EXCR`, `CHQ_AGENCE`, `RG-OP-02` |
| Tests | commencent par le numéro de la règle | `RG-OP-02 cas A : …` |
| Git | trois branches officielles `develop` → `staging` → `production`, pas de `main` ; branches de travail `feat/`, `fix/`, `chore/` depuis `develop` ; Conventional Commits | `feat(lastmile): …` |

Vocabulaire métier en français, comme dans les cahiers (EXCR, Runsheet, Chef Dépôt, DailyCash…) ; noms techniques (tables, routes, code) en anglais.

## Règles

- **Documentation d'abord.** Avant d'implémenter toute logique métier, vérifier la documentation dans cet ordre : `docs/spec/` (SFD, font foi), puis `docs/technical/` (DAT), puis `docs/open-questions.md`.
- **Ne jamais inventer ni supposer une règle métier.** Chaque règle métier codée cite son numéro (RG-…, F-…, § du SFD). Dès qu'un point est flou, absent ou contradictoire (entre cahiers, ou entre un SFD et le DAT), ne pas le coder : consigner la question dans `docs/open-questions.md` en classant d'abord les questions **Structurantes** (modèle de données, machine à états, argent, droits, architecture : ce qui serait coûteux à défaire), puis les **Normales**, et attendre la décision avant de coder la partie concernée.
- **Ne jamais modifier `docs/spec/**`** (copie des cahiers officiels). Le DAT (`docs/technical/`) n'est modifié que sur demande.
- Pas de secret dans le dépôt : `.env.example` ne contient que des noms de variables ; ne jamais lire ni afficher `.env*`.
- Aucune donnée personnelle dans les journaux ; ne jamais affaiblir un contrôle pour faire passer un test.
- Dans `apps/api` (ESM), les imports relatifs se terminent par `.js`.
- **Toute suppression d’un objet métier est douce** (décision n° 67) : colonne `deleted_at`, filtrée (`deletedAt: null`) dans toutes les lectures du dépôt, l’objet supprimé ne s’attribue plus, identifiants uniques libérés si besoin, audit de la suppression. Jamais `delete` / `deleteMany` ni `DELETE FROM` sur un objet métier ; seules les lignes de liaison remplacées en bloc (rôles et périmètres d’un compte, droits d’un rôle, jours d’ouverture d’un circuit) s’effacent. Test `apps/api/src/modules/soft-delete.spec.ts`.
- **Une seule infobulle dans toute la plateforme** : le composant `Tooltip` de `@droppex/ui` (dans le back-office, `Hint` de `shared/components/hint.tsx`), jamais l'attribut HTML `title` ni une infobulle faite à la main ; même aspect, même délai, même comportement au clavier partout. Une abréviation ou une pastille (jours L M M J V S D, zone A/B/C, rôles tronqués…) porte son libellé complet en infobulle, et le texte reste lisible par les lecteurs d'écran (`sr-only` ou `aria-label`). L'infobulle complète, elle ne remplace jamais une information indispensable sur mobile (pas de survol au toucher).
- **Écrans web pour ordinateur, tablette et mobile** (guide UI/UX §5.2, §13) : chaque écran du portail et du back-office fonctionne et se vérifie à **1440 px** (ordinateur, ≥ 1024 px), **768 px** (tablette, 768–1023 px) et **375 px** (mobile, < 768 px), en clair et en sombre. Exigences : jamais de défilement horizontal de la page ; menu latéral en tiroir sous 768 px (une seule barre collante, tiroir fermé après chaque navigation et par Échap) ; listes en **cartes empilées** quand le tableau ne tient pas (sous 1024 px dans le back-office) et colonnes secondaires masquées par palier ; aucun tableau coupé par son cadre ; fenêtres pleine largeur sur mobile avec corps défilant (`max-h-[90dvh]`) ; cibles tactiles de 44 px sur mobile ; propriétés logiques (`ms-`, `pe-`, `start-`…) pour l’arabe ; chaque bouton d’une carte nomme son objet (« Modifier le circuit SOU-01 », pas dix « Modifier »). Tout nouvel écran ou parcours a son test de bout en bout aux trois tailles dans `e2e/` (`pnpm e2e`).

## Méthode de travail (DAT §17)

1. Lire la section du SFD (`docs/spec/`) puis du DAT (`docs/technical/`) concernée et le `CLAUDE.md` de l'app ; vérifier `docs/open-questions.md` ; y consigner toute question nouvelle (structurantes d'abord) avant de planifier.
2. Planifier ; le plan cite les numéros de règles et les sections.
3. Construire, puis `pnpm typecheck` et `pnpm lint` jusqu'au vert.
4. **Terminé** = types et contrôles verts, tests verts, documentation (CLAUDE.md du module ou de l'app) à jour, aucune question ouverte contournée.

## Glossaire des états et codes (DS-01, importé)

@docs/spec/ds-01-abreviations-etats-codes.md
