# apps/api — CLAUDE.md

Serveur NestJS 12 (ESM). Voir aussi le `CLAUDE.md` racine (règles d'or, sources de vérité).

## Aujourd'hui (étape 0 : socle, `identity`, `geo` ; tables de `accounts`)

- `src/main.api.ts` + `src/api.module.ts` : serveur HTTP, port 3000, `GET /health` (PostgreSQL, Redis, S3 : 200, ou 503 si l'un ne répond pas) et `GET /health/live` (processus seul, pour les conteneurs) dans `src/health/`.
- `src/core/` : `config` (variables validées par Zod, jeton `ENV`), `database` (`PrismaService`), `redis` (`RedisService`), `storage` (`StorageService`, S3). `redis/` et `storage/` complètent l'arborescence du DAT §6.
- Socle des modules métier (DAT §6) :
  - Routes sous `/api/v1` (`configureHttp`, `src/core/http/`), sauf `/health`. **Toute route est protégée** par `AuthGuard` (`APP_GUARD`) : `@Public()` pour l'ouvrir, `@Permission('module.fonction', 'READ'|'WRITE'|'APPROVE')` pour exiger un droit (403 sinon), `@CurrentUser()` pour lire l'utilisateur (droits et `scope`). Le garde lit les droits par le port `PRINCIPAL_RESOLVER`, fourni par `identity`.
  - Périmètre (`src/core/scope/`) : `assertBranchInScope(scope, id)` (404 hors périmètre) et `branchFilter(scope)` dans chaque lecture.
  - Langues (décision n° 45, `src/core/i18n/locale.ts`) : la langue de la réponse vient d'`Accept-Language` (fr, en, ar ; fr sinon), en-tête `Content-Language` sur toutes les réponses. Les titres d'erreur et les messages de `errors[]` sont traduits depuis `@droppex/i18n` (`errors.json`, une seule source) ; le `code` ne change jamais. **Tout nouveau code d'erreur doit avoir sa traduction fr/en/ar** dans `packages/i18n/src/locales/*/errors.json` (test `locale.spec.ts`). Chaque entrée de `errors[]` porte un `code` (code Zod, violation de mot de passe).
  - Erreurs : `throw new DomainError('CODE_STABLE', status)` ou `Errors.notFound()`… ; `ProblemDetailsFilter` (`APP_FILTER`) répond en `application/problem+json`, sans détail technique.
  - Validation : `@ZodBody(Schema)` pour le corps et `@ZodQuery(Schema)` pour les paramètres de requête (`src/core/validation/zod-params.ts`), avec des `z.strictObject` (champ inconnu = 400 `VALIDATION_FAILED`). Le même schéma Zod valide **et** décrit l'entrée dans Swagger. Jamais `@Body(...)` ni `@Query(...)` : l'entrée n'apparaîtrait pas dans `/docs` (un test le refuse). Paramètres de chemin : `@Param('id', new ZodValidationPipe(IdParamSchema))`.
  - Transaction : `@Transactional()` sur la méthode d'action (nestjs-cls) ; le dépôt utilise `TransactionHost` (`txHost.tx`). Une action qui doit invalider un cache le fait **après** la méthode transactionnelle.
  - Audit : `AuditService.record({ action: 'module.objet.action_au_passé', … })` dans la transaction ; `platform.audit_log` refuse UPDATE et DELETE (déclencheur).
  - Suppression (décision n° 67) : **toujours douce** pour un objet métier. Colonne `deleted_at` (`TIMESTAMPTZ(3)`), date de `CLOCK`, posée par un `updateMany` conditionné par `version` et `deletedAt: null` ; toutes les lectures du dépôt filtrent `deletedAt: null` ; l’objet supprimé ne s’attribue plus ; identifiants uniques libérés si besoin ; audit `module.objet.deleted`. Seules les lignes de liaison remplacées en bloc peuvent être effacées (liste blanche du test `src/modules/soft-delete.spec.ts`, qui refuse tout autre `delete` / `deleteMany` / `DELETE FROM`).
  - Paramètres (règle d'or n° 7) : `defineSetting({ key, schema, defaultValue, source })` dans le module, lus par `SettingsService.get(...)` (`platform.settings` remplace la valeur par défaut).
  - Horloge `CLOCK` (jamais `new Date()` dans une règle), `CryptoService` (AES-256-GCM pour `*_enc`, HMAC pour les empreintes), `RateLimiterService` (compteurs Redis), `TokenService` (jetons EdDSA).
- Modules métier (`src/modules/`) : `identity` (connexion, droits, périmètres ; administration des comptes, rôles et droits par `/admin`, décision n° 50), `geo` (référentiel géographique) et `accounts` (comptes clients : tables seulement, phase 1). Voir leur `CLAUDE.md`. Chaque module a un `ownership.json` vérifié par `src/modules/ownership.spec.ts`.
- Données de référence : `pnpm db:seed` (24 gouvernorats, 323 délégations (liste officielle, décision n° 42 ; sans délai ni agence, rattachées ensuite par leur circuit, décision n° 65), 8 agences, rôles livrés, 15 comptes par défaut `admin@droppex.com` et `<rôle>@droppex.com` avec le mot de passe `Admin123??` ou `SEED_DEFAULT_PASSWORD` ; mêmes données en production, décision n° 41 ; un compte existant n'est jamais modifié). Premier compte : `pnpm --filter @droppex/api user:create --email … --name … --role SUPER_ADMIN --scope GLOBAL` (mot de passe sur l'entrée standard).
- Temps réel (`src/core/realtime/`, DAT §9) : passerelle Socket.IO dans l'API seulement (websocket seul, partagée entre instances par l'adaptateur Redis, `setupRealtime`). Envoyer **uniquement** par `RealtimePublisher.emit(rooms.xxx(id), 'module.objet.action', { id, état, version })`, depuis l'API ou le worker ; jamais de nom de salle écrit à la main, jamais de donnée détaillée ni personnelle dans un message. Le client ne choisit jamais ses salles et aucun message client n'est traité. Le client envoie son jeton d'accès dans `auth.token` ; `IdentityRealtimeAuthenticator` (module `identity`) attribue les salles `user:{id}` et `branch:{id}` du périmètre, sinon `AUTH_REQUIRED`. Origines web autorisées : `WEB_ORIGINS`.
- Notifications FCM (`src/core/push/`, DAT §9, §14) : `PushSender.send(jeton, { title, body, data: { type, id, version } })`, priorité haute, canal `urgent`. Renvoie `invalid-token` (jeton à supprimer) ou `disabled` sans `GOOGLE_APPLICATION_CREDENTIALS` ; les autres erreurs remontent (nouvelle tentative). Titre et texte sans donnée personnelle. Le stockage des jetons viendra avec le module `notifications`.
- E-mails (`src/core/mail/`) : `MailSender.send({ to, subject, text, html })`, transport SMTP `nodemailer` depuis `SMTP_URL` (obligatoire ; Mailpit `smtp://127.0.0.1:1025` en développement, boîte sur http://localhost:8025) et `MAIL_FROM`. Envoi direct pendant la requête : réservé aux codes de connexion (décision n° 48) et aux accès d'un compte (mot de passe provisoire, décision n° 61, lien `BACKOFFICE_URL`) ; les autres e-mails passeront par la file `notifications` (DAT §9). Ni adresse ni contenu dans les journaux. Tests : `MAIL_TRANSPORT` remplacé par `TestMailbox`. Textes : `emails.json` de `@droppex/i18n`, lus par `emailTexts()` (`src/core/i18n/emails.ts`). **Gabarit commun** : tout e-mail est produit par `renderEmail({ locale, subject, title, preheader, blocks })` (`src/core/mail/email-layout.ts`), qui rend le HTML, la version texte et les images jointes ; blocs `paragraph`, `code`, `field`, `button`, `notice` ; textes bruts, échappés par le gabarit ; jamais de HTML écrit à la main dans un module. Thème du back-office (orange `#EA580C`, carte blanche, Inter / JetBrains Mono), arabe de droite à gauche, sombre si la messagerie le permet. Signature : logo, prix « Delivery Award 2023 », adresse et téléphone (`DROPPEX_CONTACT`, textes du modèle `layout`). Images dans `apps/api/assets/email/`, jointes par `cid:` (pas d'hébergement public), copiées dans l'image Docker (`assets/` à côté de `dist/`). Aperçu : boîte Mailpit.
- CORS (DAT §11) : `setupCors` (`src/core/config/setup-cors.ts`, appelé dans `main.api.ts`) n'autorise que les sites de `WEB_ORIGINS`, comme le temps réel, avec les identifiants (cookie du jeton de renouvellement). Le portail, le back-office et l'application Livreur appellent `GET /health` pour vérifier la communication.
- Documentation OpenAPI : `/docs` (Swagger) et `/docs-json`, publique (`docs/open-questions.md` n° 5 : à réserver au personnel technique maintenant que l'authentification existe), `src/core/docs/`, schéma `bearer`. Chaque route décrit ses réponses avec un schéma **Zod** converti par `zodToOpenApi` (`@ApiOkResponse({ schema: zodToOpenApi(...) })`), jamais avec des classes class-validator ; le type TypeScript se déduit du même schéma (`z.infer`). Pas d'`id` dans `.meta()` des schémas convertis (Zod produirait une référence que Swagger ne suit pas). Le document sert aussi à générer le client web : `pnpm --filter @droppex/api openapi:export` (`src/cli/export-openapi.ts`, `buildOpenApiDocument` de `setup-docs.ts`, sans serveur lancé) écrit `packages/api-client/openapi.json` ; le test `test/openapi-snapshot.int-spec.ts` échoue si ce fichier n'est plus à jour. Après toute route ou tout schéma changé : exporter, puis `pnpm generate`.
- Tests Vitest, deux projets : `unit` (`*.spec.ts` à côté du code, `pnpm test`) et `int` (`test/*.int-spec.ts`, `pnpm test:int`) avec les vrais services, dans une base à part `<base>_test` créée, migrée et remplie par `test/global-setup.ts` (outils : `test/helpers.ts`). `test/permissions-matrix.int-spec.ts` appelle chaque route protégée avec chaque rôle livré : toute nouvelle route `@Permission` doit y être ajoutée. Injecter avec `@Inject(...)` explicite.
- Tâches de fond (`src/core/jobs/`, DAT §9) : BullMQ par `@nestjs/bullmq`, chargé dans l'API et le worker (`JobsModule`, global). Les sept files du DAT sont déclarées dans `QUEUES` (`queues.ts`) : toujours `QUEUES.x`, jamais un nom écrit à la main. Ajouter une tâche : `@InjectQueue(QUEUES.x) private readonly queue: Queue`, puis `queue.add('nom', données)` (données sans information personnelle inutile : elles restent dans Redis). Options par défaut (`job-options.ts`) : 5 tentatives, délai croissant (2 s, 4 s, 8 s…), tâches réussies gardées 24 h, tâches en échec **jamais effacées** (file des échecs, relance par un administrateur plus tard). Clés Redis préfixées `droppex`, connexions propres à BullMQ (`REDIS_URL`), Redis sans éviction (`noeviction`, obligatoire). Les traitements (`@Processor(QUEUES.x, { concurrency })`) se déclarent **uniquement** dans `WorkerModule` ; la priorité entre files se règle par leur concurrence (la plus forte pour `driver-push`). Un consommateur d'événements enregistre `processed_events` dans sa transaction (anti-doublon, viendra avec `outbox`). Pas encore d'`outbox` ni de traitement métier.
- Tâches programmées (cron, DAT §9 « Règles liées au temps ») : méthode d'un fournisseur **du worker** marquée `@ScheduledTask({ id: 'module.objet.action', pattern: '0 2 * * *' })` (ou `every` en ms). Au démarrage, `SchedulerService` en fait des planifications BullMQ de la file `scheduled`, en heure de Tunisie (`Africa/Tunis`), et retire celles qui ne sont plus déclarées ; `ScheduledProcessor` exécute la méthode nommée par le job. Une seule exécution par échéance même avec plusieurs workers, rattrapée au redémarrage si le worker était arrêté, avec nouvelles tentatives et file des échecs. La méthode doit pouvoir être rejouée sans effet double. Les valeurs « ex. » des cahiers (plage 08h30–17h00, seuils 48 h, 90 min…) se lisent dans `settings` à l'exécution, jamais dans le cron. **Jamais `@nestjs/schedule` ni `setInterval`** : ils tourneraient dans chaque instance. Une échéance ponctuelle (délai SLA d'une plainte, colis non bippé 2 h après désensachage) n'est pas un cron : `queue.add(nom, données, { delay, jobId })` avec un `jobId` déterministe, annulée par `queue.remove(jobId)` si l'objet avance.
- `src/main.worker.ts` + `src/worker.module.ts` : worker (écrit « worker started ») ; aucune tâche programmée déclarée pour l'instant.
- Prisma configuré (`prisma.config.ts`, `prisma/schema/`, un fichier par module) ; client généré dans `src/generated/prisma` (ignoré par git, `pnpm generate`).
- Imports relatifs terminés par `.js`. Pas encore : `outbox`, `Idempotency-Key`, interrupteurs de fonctionnalités.

## Cible (DAT §6 à §12) — à construire seulement quand c'est demandé

**Un seul code, deux démarrages** : `main.api.ts` (REST + Socket.IO) et `main.worker.ts` (BullMQ, distribution des événements, tâches programmées).

**Chemin d'une requête** (§6) : identité (jeton) → droit (`@Permission('ops.runsheet', 'WRITE')`, sinon 403) → anti-doublon (`Idempotency-Key`) → validation Zod (champ inconnu refusé) → action métier dans **une** transaction (filtre de périmètre, règles du domaine, écritures, événement dans `outbox`) → réponse sans les champs non autorisés → le worker distribue l'événement après commit.

**Forme d'un module** (`src/modules/<module>/`) :

| Dossier | Contenu | Règle |
| --- | --- | --- |
| `public/` | Façade et types d'événements | Seul dossier importable par un autre module |
| `api/` | Contrôleurs REST, Socket.IO | Aucune règle métier |
| `application/` | Une action métier par fichier (`*.command.ts`, `*.job.ts`) | Orchestration et transaction |
| `domain/` | Machines à états, calculs, contrôles, erreurs | Pas de NestJS, pas de Prisma, pas d'horloge système |
| `infrastructure/` | Accès Prisma, appels externes | Seul endroit qui touche la base |
| `ownership.json` | Tables du module | Vérifié par un test |
| `CLAUDE.md` | Objectif, tables, règles avec leurs numéros, événements, pièges | À créer avec le module |

Les modules à règles fortes (`shipments`, `pickup`, `hub`, `lastmile`, `debrief`, `returns`, `offices`, `finance`, `care`) mettent toutes leurs règles dans `domain/`.

**Prisma** : version 7, épinglée à `7.10.1` (`prisma` et `@prisma/client`, sans `^`), voir `docs/open-questions.md` n° 4. Connexion par l'adaptateur `@prisma/adapter-pg`. Les exemples TypeORM du skill `nestjs-best-practices` ne s'appliquent pas ici.

**Règles techniques** (§6) :
- Erreurs au format `application/problem+json` avec un `code` stable (`PARCEL_TRANSITION_NOT_ALLOWED`) ; jamais de détail technique.
- Heure par l'horloge injectable, fuseau `Africa/Tunis` (cut-off 14h00, J+15…) ; fausse horloge dans les tests.
- Toute valeur « ex. » lue par le service `settings`, jamais en dur.
- Montants en millimes (BIGINT) ; formatage 0,000 DT.
- Frontières vérifiées par le lint (imports seulement depuis `public/`) et par `ownership.json`.

## Où lire

| Sujet | DAT |
| --- | --- |
| Modules, responsabilités, qui appelle qui, échanges | §5 |
| Arborescence complète du serveur, `core/` | §6 |
| Tables, conventions, index | §7 |
| Routes et conventions d'API | §8 |
| Événements, salles Socket.IO, BullMQ, règles horaires, cache | §9 |
| Authentification, rôles, droits, périmètres | §10 |
| Sécurité, données personnelles | §11 |
| Cycle de vie du colis, transitions, grand livre, anti-doublon, hors réseau | §12 |

Règles métier : le SFD du module (correspondance dans `docs/spec/README.md`). Toute modification dans `finance`, `debrief` ou `identity` demande une relecture sécurité et code (DAT §17).
