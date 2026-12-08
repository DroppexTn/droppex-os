# apps/api — CLAUDE.md

Serveur NestJS 12 (ESM). Voir aussi le `CLAUDE.md` racine (règles d'or, sources de vérité).

## Aujourd'hui (squelette)

- `src/main.api.ts` + `src/api.module.ts` : serveur HTTP, port 3000, `GET /health` (PostgreSQL, Redis, S3 : 200, ou 503 si l'un ne répond pas) et `GET /health/live` (processus seul, pour les conteneurs) dans `src/health/`.
- `src/core/` : `config` (variables validées par Zod, jeton `ENV`), `database` (`PrismaService`), `redis` (`RedisService`), `storage` (`StorageService`, S3). `redis/` et `storage/` complètent l'arborescence du DAT §6. La transaction partagée (`nestjs-cls`) reste à ajouter avec le premier module métier.
- Temps réel (`src/core/realtime/`, DAT §9) : passerelle Socket.IO dans l'API seulement (websocket seul, partagée entre instances par l'adaptateur Redis, `setupRealtime`). Envoyer **uniquement** par `RealtimePublisher.emit(rooms.xxx(id), 'module.objet.action', { id, état, version })`, depuis l'API ou le worker ; jamais de nom de salle écrit à la main, jamais de donnée détaillée ni personnelle dans un message. Le client ne choisit jamais ses salles et aucun message client n'est traité. Toute connexion est refusée (`AUTH_REQUIRED`) tant que le module `identity` ne fournit pas `REALTIME_AUTHENTICATOR` (jeton → droits → salles). Origines web autorisées : `WEB_ORIGINS`.
- Notifications FCM (`src/core/push/`, DAT §9, §14) : `PushSender.send(jeton, { title, body, data: { type, id, version } })`, priorité haute, canal `urgent`. Renvoie `invalid-token` (jeton à supprimer) ou `disabled` sans `GOOGLE_APPLICATION_CREDENTIALS` ; les autres erreurs remontent (nouvelle tentative). Titre et texte sans donnée personnelle. Le stockage des jetons viendra avec le module `notifications`.
- CORS (DAT §11) : `setupCors` (`src/core/config/setup-cors.ts`, appelé dans `main.api.ts`) n'autorise que les sites de `WEB_ORIGINS`, comme le temps réel. Le portail, le back-office et l'application Livreur appellent `GET /health` pour vérifier la communication.
- Documentation OpenAPI : `/docs` (Swagger) et `/docs-json`, publique (`docs/open-questions.md` n° 5), `src/core/docs/`. Chaque route décrit ses réponses avec un schéma **Zod** converti par `zodToOpenApi` (`@ApiOkResponse({ schema: zodToOpenApi(...) })`), jamais avec des classes class-validator ; le type TypeScript se déduit du même schéma (`z.infer`). Pas d'`id` dans `.meta()` des schémas convertis (Zod produirait une référence que Swagger ne suit pas).
- Tests Vitest : `*.spec.ts` à côté du code, `test/*.int-spec.ts` avec les vrais services. Injecter avec `@Inject(...)` explicite.
- Tâches de fond (`src/core/jobs/`, DAT §9) : BullMQ par `@nestjs/bullmq`, chargé dans l'API et le worker (`JobsModule`, global). Les sept files du DAT sont déclarées dans `QUEUES` (`queues.ts`) : toujours `QUEUES.x`, jamais un nom écrit à la main. Ajouter une tâche : `@InjectQueue(QUEUES.x) private readonly queue: Queue`, puis `queue.add('nom', données)` (données sans information personnelle inutile : elles restent dans Redis). Options par défaut (`job-options.ts`) : 5 tentatives, délai croissant (2 s, 4 s, 8 s…), tâches réussies gardées 24 h, tâches en échec **jamais effacées** (file des échecs, relance par un administrateur plus tard). Clés Redis préfixées `droppex`, connexions propres à BullMQ (`REDIS_URL`), Redis sans éviction (`noeviction`, obligatoire). Les traitements (`@Processor(QUEUES.x, { concurrency })`) se déclarent **uniquement** dans `WorkerModule` ; la priorité entre files se règle par leur concurrence (la plus forte pour `driver-push`). Un consommateur d'événements enregistre `processed_events` dans sa transaction (anti-doublon, viendra avec `outbox`). Pas encore d'`outbox` ni de traitement métier.
- Tâches programmées (cron, DAT §9 « Règles liées au temps ») : méthode d'un fournisseur **du worker** marquée `@ScheduledTask({ id: 'module.objet.action', pattern: '0 2 * * *' })` (ou `every` en ms). Au démarrage, `SchedulerService` en fait des planifications BullMQ de la file `scheduled`, en heure de Tunisie (`Africa/Tunis`), et retire celles qui ne sont plus déclarées ; `ScheduledProcessor` exécute la méthode nommée par le job. Une seule exécution par échéance même avec plusieurs workers, rattrapée au redémarrage si le worker était arrêté, avec nouvelles tentatives et file des échecs. La méthode doit pouvoir être rejouée sans effet double. Les valeurs « ex. » des cahiers (plage 08h30–17h00, seuils 48 h, 90 min…) se lisent dans `settings` à l'exécution, jamais dans le cron. **Jamais `@nestjs/schedule` ni `setInterval`** : ils tourneraient dans chaque instance. Une échéance ponctuelle (délai SLA d'une plainte, colis non bippé 2 h après désensachage) n'est pas un cron : `queue.add(nom, données, { delay, jobId })` avec un `jobId` déterministe, annulée par `queue.remove(jobId)` si l'objet avance.
- `src/main.worker.ts` + `src/worker.module.ts` : worker (écrit « worker started ») ; aucune tâche programmée déclarée pour l'instant.
- Prisma configuré (`prisma.config.ts`, `prisma/schema/`, un fichier par module) ; client généré dans `src/generated/prisma` (ignoré par git, `pnpm generate`).
- Pas de table, pas d'auth, pas de module métier. Imports relatifs terminés par `.js`.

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
