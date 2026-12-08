# Revue des recommandations reçues sur le DAT — modifications à apporter pour la v1.1

Date : 08/12/2026 · Document analysé : *Validation du DAT & recommandations — Droppex OS V5.0* (Maîtrise d'ouvrage / Architecture solution).
Document de référence : [cahier-technique-v5.md](cahier-technique-v5.md) (DAT v1.0 du 04/12/2026).

> **Intégré dans le DAT v1.1 du 08/12/2026** (résumé en §22 du DAT). Les questions de la section 7 y sont numérotées ainsi : Q-S1 → AV-34, Q-S2 → AV-35, Q-N1 → AV-36, Q-N3 → AV-37, Q-N4 → AV-38, Q-N2 → AV-39 ; Q-N5 complète AV-08 et Q-N6 complète AV-26. Q-S3 (Wallet) n'est pas reprise : la décision n° 10 reste en vigueur. Le dépôt n'a pas de branche `main` : la protection décrite ici (T11, M17-1) s'applique aux trois branches officielles `develop`, `staging` et `production` (décision n° 30).

## 1. Objet et méthode

Ce document compare chaque recommandation reçue avec le DAT v1.0, les cahiers fonctionnels ([../spec/](../spec/README.md)) et les décisions déjà prises ([../open-questions.md](../open-questions.md)). Il donne la liste des modifications à apporter au DAT pour la v1.1, et signale les recommandations à écarter, avec leur raison.

Critères appliqués :

1. **Les SFD font foi sur le métier.** Le DAT n'ajoute aucune fonctionnalité (DAT, objet du document ; `CLAUDE.md`). Une fonctionnalité nouvelle doit d'abord être écrite dans un SFD, ou décidée par le maître d'ouvrage avec toutes ses règles dans `open-questions.md`. Elle n'entre dans le DAT qu'ensuite.
2. **Charge réelle.** Environ 80 requêtes par seconde et 25 transactions d'écriture par seconde à l'heure de pointe, sur deux serveurs (DAT §2, §16). Une brique qui ne règle pas un problème réel à cette échelle n'est pas ajoutée.
3. **Coût de retour arrière.** Ce qui touche le modèle de données, l'argent, les droits ou la machine à états se décide avant de coder. Le reste peut attendre le besoin.

Légende :

| Verdict | Sens |
| --- | --- |
| **RETENU** | À intégrer dans le DAT v1.1 tel que recommandé |
| **RETENU, ADAPTÉ** | Le fond est bon ; la v1.1 l'intègre sous une forme plus simple ou plus précise |
| **DÉJÀ COUVERT** | Le DAT v1.0 le prévoit déjà ; au plus une précision |
| **DIFFÉRÉ** | Pertinent plus tard, à une condition précise ; rien à coder aujourd'hui |
| **NON RETENU** | Inadapté au contexte, ou contraire à une règle ou à une décision existante |
| **SFD D'ABORD** | Fonctionnalité métier absente des SFD : à spécifier par le maître d'ouvrage avant d'entrer dans le DAT |

## 2. Synthèse

| # | Recommandation | Section DAT | Verdict |
| --- | --- | --- | --- |
| T1 | Scinder le worker en `worker-critical` et `worker-heavy` | §3, §9, §16 | **RETENU, ADAPTÉ** |
| T2 | Activer PostGIS dès l'étape 0 | §4, §7 | **DIFFÉRÉ** (selon AV-10) |
| T3 | ZPL ou pdf-lib au lieu de Chromium pour les étiquettes thermiques | §4 | **NON RETENU** (Chromium conservé, mieux réglé) |
| T4 | PgBouncer pour isoler les pools de connexions | §4, §15 | **NON RETENU** (remplacé par des limites par compte PostgreSQL) |
| T5 | Feature flags dans `settings` | §6 | **RETENU, ADAPTÉ** (périmètre restreint) |
| T6 | Hachage aveugle HMAC (`cin_hash`, `rib_hash`) | §7, §11 | **RETENU, ADAPTÉ** (`cin_hash` ; `rib_hash` sur question) |
| T7 | `statement_timeout` et `lock_timeout` | §7, §15 | **RETENU** |
| T8 | Réplica en lecture pour la BI et les exports | §15, §16 | **RETENU, ADAPTÉ** (la base de secours d'AV-24 sert de réplica) |
| T9 | `mem_limit` et `/health` sur chaque conteneur | §16 | **RETENU, ADAPTÉ** (plus un correctif sur l'auto-guérison) |
| T10 | Comparatif PostgreSQL géré / serveur auto-hébergé | §16, AV-13 | **RETENU** (livrable à part, pas un texte du DAT) |
| T11 | Protection de la branche `main` et contrôles bloquants | §17 | **RETENU, ADAPTÉ** |
| T12 | `architecture-check` en CI | §17 | **RETENU, ADAPTÉ** (contrôle déterministe ESLint, pas l'agent) |
| T13 | Double validation sur les zones sensibles | §17 | **DÉJÀ COUVERT**, à étendre aux règles ESLint et aux migrations |
| T14 | Avancer un socle Flotte et des KPIs Direction à la fin de l'étape 2 | §18 | **RETENU, ADAPTÉ** (KPIs opérationnels seulement) |
| T15 | Tables de synthèse et partitionnement | §7, §15 | **DÉJÀ COUVERT** |
| T16 | 2 conteneurs API, extraction possible d'un module plus tard | §3, §6 | **DÉJÀ COUVERT** |
| F1 | Module 8 : Droppex Wallet et cartes TND | §5, §7, §12 | **NON RETENU** (contraire à la décision n° 10) |
| F1b | Compte de cantonnement dans le grand livre | §12 | **DÉJÀ COUVERT** par le modèle ; question au comptable (AV-08) |
| F2 | Sous-module 7.9 : contrats et kits légaux RH | §5, §7, §8 | **SFD D'ABORD** (peut-être dans le cahier Iberis HR, AV-26) |
| F3 | Rotation des mots de passe tous les 60 jours | §7, §10 | **NON RETENU** (contraire à l'OWASP ASVS niveau 2 visé par le DAT) |
| F4 | Validation des sous-comptes par le Directeur Commercial | §7, §8 | **SFD D'ABORD** |
| F5 | Gestion des utilisateurs internes dans le menu RH | §10, §13 | **RETENU, ADAPTÉ** (choix d'écran, sans changer les droits) |
| F6 | Essai Pro Sender 7 jours, puis 30 DT par mois | §9, §12 | **SFD D'ABORD** (règles d'argent absentes) |

Les arbitrages des points AV et OP (section 5 du document reçu) sont traités en section 6 ci-dessous.

## 3. Points de vigilance sur le document reçu

1. **« GO étape 0 » alors que deux points bloquants restent ouverts.** Le DAT §18 fait bloquer l'étape 0 par AV-12, AV-13 et AV-24. Le document valide AV-24, mais coche « À ajuster » pour AV-12 et « À voir » pour AV-13. Pour lever la contradiction, voir la modification M18-2 : ces deux points bloquent la mise en production, pas le code de l'étape 0.
2. **Le Module 8 Wallet contredit une décision déjà prise.** La décision n° 10 de `open-questions.md` (08/12/2026) écarte explicitement le « wallet et cartes Droppex Pay ». Aucun SFD ne parle de wallet, de KYC ni de cartes. Émettre des cartes et tenir des comptes de paiement suppose en outre un statut réglementé (agrément de la Banque centrale de Tunisie), hors du périmètre d'une plateforme logistique.
3. **La rotation des mots de passe contredit la section 11 que le document valide.** Le DAT vise l'OWASP ASVS niveau 2. Or l'ASVS (v4.0.3, exigence 2.1.10) et le NIST SP 800-63B demandent de ne **pas** imposer de changement périodique des mots de passe.
4. **Cinq compléments métier sont absents des SFD** (F2, F3, F4, F6, et F1). Le DAT ne peut pas les introduire seul (critère 1). Ils doivent d'abord être spécifiés par le maître d'ouvrage, avec toutes leurs règles.
5. **Arbitrages incomplets.** OP-06 sans tarif TG ni liste complète des codes Linehaul (« etc. »), OP-15 « À voir », AV-16 et AV-23 « À fournir ». Ces points ne sont donc pas tranchés : ils continuent de bloquer les parties concernées de l'étape 1.

## 4. Modifications à apporter au DAT (v1.1), section par section

Chaque ligne indique l'action (**Ajouter**, **Modifier**, **Supprimer**), le texte ou le contenu attendu, et la raison.

### En-tête : version du document

| Réf. | Action | Contenu |
| --- | --- | --- |
| M0-1 | Ajouter | Ligne « 1.1 · date · intégration des arbitrages du maître d'ouvrage (AV-03, AV-06, AV-17, AV-21, AV-24, AV-27, OP-06 partiel, OP-19) et des recommandations techniques retenues (ce document) · à valider ». |

### §1 Synthèse des choix

| Réf. | Action | Contenu |
| --- | --- | --- |
| M1-1 | Modifier | Le paragraphe d'architecture : « l'API et **deux** processus worker issus du même code (critique et lourd) » (voir T1). |
| M1-2 | Ajouter | Une phrase sur les garde-fous du monolithe : workers séparés par criticité, limites de temps des requêtes SQL, limites de connexions par compte PostgreSQL, frontières de modules contrôlées en CI. Ces garde-fous reprennent les trois limites relevées par le document reçu (§4) sans ajouter de serveur. |

### §2 Estimation de charge

| Réf. | Action | Contenu |
| --- | --- | --- |
| M2-1 | Modifier | HYP-9 : « confirmée (AV-27, décision du jj/mm/2026) » ; la ligne passe des hypothèses aux chiffres imposés. |
| M2-2 | Ajouter | Sous « Volumes stockés par an » : une fois AV-12 tranché, l'effet des durées de conservation. Avec la proposition reçue (colis, grand livre et audit pendant 10 ans ; GPS 6 mois), le GPS plafonne vers 5 Go, mais les tables conservées 10 ans dépassent le disque de 500 Go vers la 5e année. Il faut donc archiver les partitions anciennes hors de la base chaude (voir M16-5). |

### §3 Architecture globale

| Réf. | Action | Contenu |
| --- | --- | --- |
| M3-1 | Modifier | Le schéma : remplacer « Processus worker » par deux boîtes, **worker-critical** (`events`, `driver-push`, `scheduled`) et **worker-heavy** (`documents`, `imports-exports`, `webhooks`, `notifications`). |
| M3-2 | Modifier | Le tableau « Répartition sur les serveurs » : « Nginx, 2 conteneurs API, 2 conteneurs worker (critique et lourd), Redis ». |
| M3-3 | Ajouter | La justification : un pic de rendu PDF (Runsheets de 07h00 à 08h30, Chromium) ne doit jamais retarder une alerte STOP LIVRAISON (objectif 2 s, §8.6.1) ni la distribution des événements. Même image et même code : seule la liste des files traitées change, par une variable d'environnement (par exemple `WORKER_QUEUES`). |

**Pourquoi la file `notifications` va dans le worker lourd** : les SMS et WhatsApp dépendent d'un fournisseur externe lent ; seul FCM (`driver-push`) est sur le chemin des 2 s.

### §4 Stack technologique

| Réf. | Action | Contenu |
| --- | --- | --- |
| M4-1 | Modifier | La ligne « Documents » : ajouter « une seule instance de Chromium réutilisée par le worker lourd (pas un lancement par document) ; un PDF par lot d'étiquettes, pas un par étiquette ». |
| M4-2 | Ajouter | Une ligne **OPT** : « Sortie ZPL pour les mini-tickets du quai, seulement si AV-16 révèle des imprimantes Zebra au Hub. » |
| M4-3 | Ajouter | Sous le tableau, « Briques étudiées et non retenues » : PostGIS (différé, voir T2), PgBouncer (voir T4), pdf-lib (voir T3), avec une phrase de raison pour chacune. Cela évite de reposer la question à chaque revue. |

### §5 Modules métier et interactions

| Réf. | Action | Contenu |
| --- | --- | --- |
| M5-1 | Ajouter | Dans « Les échanges entre modules » : `lastmile` → `hr`, « Forçage d'un livreur indisponible (OP-19) : notification à la RH », par événement. |
| M5-2 | Aucune | Pas de module `wallet` (F1), pas de sous-module 7.9 (F2) tant qu'ils ne sont pas spécifiés (section 5 ci-dessous). Le découpage reste à 18 modules. |

### §6 Architecture backend

| Réf. | Action | Contenu |
| --- | --- | --- |
| M6-1 | Ajouter | Dans « Règles techniques du serveur », **Interrupteurs de fonctionnalités** : un paramètre `features.<fonction>.enabled` du service `settings`, avec périmètre (global ou agence) et date d'effet. Il sert à ouvrir une nouvelle fonction agence par agence, pour les journées pilotes du §19. Fonction coupée : les routes répondent 403 avec le code `FEATURE_DISABLED` et les écrans la masquent. |
| M6-2 | Ajouter | La limite de ces interrupteurs : ils ne coupent jamais une fonction dont dépend un flux d'argent ou d'état déjà en cours (débrief, machine à états, grand livre). Ils ne remplacent ni les droits ni l'offre (§10). Aucun service externe de feature flags. |
| M6-3 | Modifier | `main.worker.ts` : « démarre les processeurs des files listées dans `WORKER_QUEUES` ; le relais de l'outbox ne tourne que dans le worker critique ». |

### §7 Modèle de données PostgreSQL

| Réf. | Action | Contenu |
| --- | --- | --- |
| M7-1 | Modifier | « Conventions communes », ligne « Données très sensibles » : ajouter « quand il faut rechercher une valeur chiffrée ou la rendre unique, une colonne `*_hash` porte un HMAC-SHA256 de la valeur normalisée, calculé avec une clé distincte de la clé de chiffrement ». |
| M7-2 | Ajouter | `cin_hash` sur `accounts`, `offices`, `walk_in_senders` (`cin_or_tax_id_hash`) et `employees` (champs d'identité). Index non unique, l'unicité éventuelle étant une règle métier à confirmer (Q-N3). |
| M7-3 | Ajouter | `rib_hash` sur `accounts` **seulement si** Q-N4 confirme un besoin (alerte sur un même RIB utilisé par plusieurs marchands). Ne pas créer la colonne par avance. |
| M7-4 | Ajouter | Une sous-section « Garde-fous d'exécution » : `statement_timeout` 5 s pour le compte applicatif de l'API, 30 s pour le compte des rapports et exports, aucun pour le compte des migrations ; `lock_timeout` 3 s ; `idle_in_transaction_session_timeout` 30 s. Réglés **par compte PostgreSQL** (`ALTER ROLE … SET …`), pas dans le code. Une action plus longue et connue relève le seuil dans sa transaction (`SET LOCAL`), avec un commentaire. |
| M7-5 | Modifier | `parcels` : ajouter `payment_method` (CASH, CHEQUE), renseigné au passage en LIVR. Suite d'AV-17 (« Livré Chq = LIVR + mode de paiement CHEQUE ») et de DS-01 (LIV_ESP, LIV_CHQ). |
| M7-6 | Modifier | `parcels.size_declared` et `size_actual`, et `tariffs` : tailles P, M, G, **TG** (OP-06). Ajouter `xlarge_supplement` (TG) à `tariffs`, montant à fournir (OP-06 reste partiellement ouvert). |
| M7-7 | Modifier | `linehaul_routes` : remplacer « (attend OP-06) » par « codes connus : TUN-SOU, SOU-MED, SFX-JEN ; liste complète à fournir (OP-06) ». |
| M7-8 | Modifier | `runsheets` : ajouter `claimed_at` et `claimed_by` (scan du QR Code Maître par le livreur, AV-21). Le livreur reste facultatif jusqu'à ce scan, comme aujourd'hui. |
| M7-9 | Ajouter | `identity.users` : `pin_hash`, `pin_attempts`, `pin_locked_until` (PIN de 4 à 6 chiffres, AV-06). |
| M7-10 | Supprimer | Rien. Aucune table du Module 8 ni du sous-module 7.9, et pas de statut `PENDING_COMMERCIAL_APPROVAL` sur `sub_accounts` (section 5). |

### §8 API REST

| Réf. | Action | Contenu |
| --- | --- | --- |
| M8-1 | Modifier | `POST /runsheets/{ref}/validate` : « Préparer puis valider (5 conditions). **Les colis restent en EDEP ou RDEP** jusqu'au scan du livreur (AV-21). » |
| M8-2 | Ajouter | `POST /driver/runsheets/{ref}/claim` : « Scan du QR Code Maître par le livreur → colis en ENCR, lots en RTRN ; le livreur devient responsable de la tournée. » Droit : Livreur (soi-même), `Idempotency-Key` obligatoire. |
| M8-3 | Ajouter | `POST /auth/pin` : changement rapide d'opérateur sur un poste partagé (AV-06), avec limite d'essais. |
| M8-4 | Aucune | Pas de routes RH 7.9, wallet, essai Pro ou validation de sous-compte tant que la section 5 n'est pas levée. |

### §9 Temps réel et tâches de fond

| Réf. | Action | Contenu |
| --- | --- | --- |
| M9-1 | Modifier | Le tableau « Files de tâches » : ajouter une colonne « Worker » (critique ou lourd), selon M3-1. |
| M9-2 | Modifier | « Le chemin des 2 secondes », étape 2 : préciser que le message FCM passe par `driver-push`, traité par le worker critique. |
| M9-3 | Aucune | Pas de tâche « fin d'essai Pro 7 jours » (F6) tant que la règle n'est pas spécifiée. La ligne existante « Rappel J+12 et mise en veille J+15 » n'est pas touchée. |

### §10 Authentification, rôles et permissions

| Réf. | Action | Contenu |
| --- | --- | --- |
| M10-1 | Modifier | « Postes partagés du dépôt » : retirer « (AV-06) » et préciser « code PIN personnel de 4 à 6 chiffres, haché, bloqué après quelques essais (nombre paramétrable) ; chaque scan est attribué à la personne du PIN » (AV-06 décidé). |
| M10-2 | Modifier | « Validation superviseur » : « forçage d'un livreur indisponible (OP-19 décidé : élévation, motif obligatoire, trace dans `audit_log`, notification à la RH) ». |
| M10-3 | Ajouter | Sous « Mots de passe » : « pas de changement périodique imposé (OWASP ASVS 2.1.10) ; changement forcé en cas de compromission suspectée ou de mot de passe retrouvé dans une fuite connue ». Voir F3 pour l'option de repli si le maître d'ouvrage maintient la rotation. |
| M10-4 | Ajouter | « La création d'un compte de connexion pour un membre du personnel part de sa fiche RH (`employees`) » (voir F5). L'attribution des rôles et la matrice des droits restent sous la fonction `access`. |

### §11 Sécurité

| Réf. | Action | Contenu |
| --- | --- | --- |
| M11-1 | Modifier | La ligne « Données très sensibles » : ajouter la clé HMAC des colonnes `*_hash`, distincte de la clé AES et gardée dans le coffre de secrets. Le CIN n'a que 10⁸ valeurs possibles : un hachage sans clé se retrouverait en quelques secondes. |
| M11-2 | Modifier | La ligne « Comptes PostgreSQL » : « un compte par usage, chacun avec sa limite de connexions (`CONNECTION LIMIT`) et ses délais (M7-4) ». |

### §12 Transactions, cohérence et argent

| Réf. | Action | Contenu |
| --- | --- | --- |
| M12-1 | Modifier | Le diagramme d'états : `EDEP --> ENCR` et `RDEP --> ENCR` deviennent « QR Code Maître scanné par le livreur » au lieu de « Runsheet validé » (AV-21). |
| M12-2 | Modifier | La phrase sous le diagramme : RET_DEP est l'action du livreur qui mène à TNT1 ou TNT2, pas un état ; « Livré Chq » = LIVR avec `payment_method = CHEQUE` (AV-17 décidé). |
| M12-3 | Modifier | Le tableau du grand livre : séparer « Banque » en comptes par compte bancaire réel. Si le comptable confirme un compte bancaire dédié aux fonds des marchands (compte de cantonnement), le virement PAYE sort de ce compte. Le modèle actuel (`ledger_accounts.owner_type = BANK`, `kind`) le permet **sans changer le schéma**. La question est ajoutée à AV-08 (Q-N5). |
| M12-4 | Ajouter | Les outils « Remove state » et « Bulk update » (AV-03 décidé) : jamais d'effacement ; un événement compensatoire `parcel_events.event_type = CORRECTION` avec motif obligatoire, droit `ops.tools:APPROVE`, passant par la machine à états. |

### §13 Frontend web

| Réf. | Action | Contenu |
| --- | --- | --- |
| M13-1 | Modifier | L'arborescence du back-office : `hr/` devient « M7 : dossiers, **collaborateurs et leur compte de connexion**, congés, paie » ; `admin/` garde « rôles et matrice des droits, paramètres, référentiel géographique, file des échecs ». |

### §14 Application Livreur

| Réf. | Action | Contenu |
| --- | --- | --- |
| M14-1 | Modifier | « Fonctionnement hors réseau », étape 1 : préciser que le scan du QR Code Maître appelle `POST /driver/runsheets/{ref}/claim`, qui exige le réseau. C'est le seul geste de la tournée qui ne peut pas être fait hors ligne, puisqu'il transfère la responsabilité des colis et de l'argent (AV-21). |

### §15 Exigences de performance

| Réf. | Action | Contenu |
| --- | --- | --- |
| M15-1 | Modifier | La ligne « Connexions à la base » : budget de connexions par compte PostgreSQL (par exemple API 2 × 20, worker critique 10, worker lourd 10, rapports 10, marge pour l'administration), ce qui laisse les connexions des scans et du débrief à l'abri de la BI et des exports, sans PgBouncer. |
| M15-2 | Ajouter | La ligne « Rapports et exports » : « lus sur la base de secours en lecture seule quand elle existe (AV-24) ; sinon sur la base principale avec le compte des rapports (délai 30 s) ». Le code utilise dès le départ un accès « lecture des rapports » distinct, configuré par une variable d'environnement qui vise la base principale tant qu'il n'y a pas de réplica. |
| M15-3 | Modifier | La ligne « Disponibilité » : retirer « à valider (AV-24) » (AV-24 décidé : 99,5 % de 06h00 à 22h00). |

### §16 Infrastructure, déploiement et dimensionnement

| Réf. | Action | Contenu |
| --- | --- | --- |
| M16-1 | Modifier | Le tableau « Dimensionnement », serveur d'application : « worker-heavy (environ 3 Go en pointe, Chromium) ; worker-critical (environ 0,5 Go) ». Le total reste sous 16 Go. |
| M16-2 | Modifier | « Base de secours (optionnelle) » devient « **Base de secours, obligatoire avant le déploiement national** (AV-24) ; sert aussi de réplica en lecture pour les rapports et exports ». |
| M16-3 | Modifier | « Organisation des conteneurs » : pour chaque conteneur, `mem_limit`, politique de redémarrage et vérification de santé. API : `/health`. Workers : vérification de santé propre (battement écrit dans Redis, ou petit port HTTP interne). La pré-production a déjà `mem_limit` et des vérifications de santé (`infra/docker/docker-compose.staging.yml`) ; la production reprend le même principe. |
| M16-4 | Ajouter | **Correctif sur l'« auto-guérison »** : avec Docker Compose (sans Swarm), un conteneur marqué *unhealthy* **n'est pas redémarré automatiquement** ; seul un processus qui s'arrête l'est. Le DAT doit donc prévoir l'une de ces deux solutions : un processus qui s'arrête de lui-même quand sa vérification interne échoue, ou un petit conteneur de surveillance qui redémarre les conteneurs *unhealthy*. |
| M16-5 | Modifier | « Sauvegardes et restauration » : PostgreSQL, sauvegarde quotidienne et PITR de 30 jours, chiffrés et hors site (AV-24 décidé). Ajouter, après décision sur AV-12, l'archivage des partitions mensuelles anciennes (détachées, exportées vers un stockage froid chiffré) et la purge automatique des positions GPS. |
| M16-6 | Ajouter | Un renvoi vers le comparatif d'hébergement (T10), à fournir avant la décision AV-13. |

### §17 Organisation du projet et Claude Code

| Réf. | Action | Contenu |
| --- | --- | --- |
| M17-1 | Ajouter | « **Protection de la branche `main`** : aucun envoi direct ; fusion seulement par demande de fusion, avec les contrôles obligatoires suivants : types, ESLint (dont frontières des modules et absence de dépendance en boucle), test `ownership.json`, tests unitaires, d'intégration et de droits ; branche à jour avant fusion. » |
| M17-2 | Ajouter | Un fichier `CODEOWNERS` qui désigne le responsable des zones sensibles : `modules/finance`, `modules/debrief`, `modules/identity`, `prisma/migrations`, `eslint.config.mjs`. Son accord est obligatoire, en plus des relecteurs security-reviewer et code-reviewer déjà prévus. |
| M17-3 | Modifier | Le paragraphe « Toute modification dans `finance`, `debrief` ou `identity`… » : ajouter les migrations Prisma et les règles ESLint de frontières. |
| M17-4 | Ajouter | La différence entre contrôle et relecture : `architecture-check` reste un modèle de tâche de Claude Code, utile pour relire, mais **pas un contrôle bloquant de la CI** (il n'est pas déterministe). Le blocage en CI repose sur ESLint (règle de frontières et `import/no-cycle`) et sur le test `ownership.json`. |
| M17-5 | Ajouter | La limite liée à l'équipe : une double validation **humaine** demande au moins deux personnes habilitées. Tant que l'équipe n'a qu'un développeur, la règle est « un accord humain (le responsable désigné) + les relecteurs automatiques ». |

La mise en place réelle de la CI et de la protection de branche reste soumise à une demande explicite (`CLAUDE.md`) ; la v1.1 du DAT ne fait que la décrire.

### §18 Ordre de développement

| Réf. | Action | Contenu |
| --- | --- | --- |
| M18-1 | Modifier | Étape 2 : ajouter un **socle Flotte minimal** : véhicules et statuts (ACTIF, ENTRETIEN, ACCIDENTEE), prix du carburant datés, saisie du kilométrage et du carburant au Morning Start, formules F-08 à F-11 (carburant corrigé). Ajouter aussi les **KPIs opérationnels de la Direction** (volumes, taux de livraison, colis bloqués 48 h, retards), alimentés par les tables `kpi_daily_*`. Les KPIs financiers (chiffre d'affaires, encaissements) restent après l'étape 3, car ils dépendent du grand livre complet. |
| M18-2 | Modifier | La colonne « À trancher avant » : AV-01 et AV-25 passent de l'étape 6 à l'étape 2, puisque le socle Flotte en dépend (véhicules des sous-traitants, catégories et capacités). |
| M18-3 | Modifier | Étape 0 : AV-12 et AV-13 bloquent **la mise en production** et l'arrivée de vraies données personnelles, pas le code de l'étape 0. La pré-production n'utilise que des données fictives (§16), elle peut donc tourner avant la décision AV-13. AV-24 est décidé. |
| M18-4 | Modifier | Étape 1 : retirer AV-03, AV-06, AV-17, AV-21 et OP-19 de la colonne « À trancher avant » (décidés). Laisser OP-06 (tarif TG, liste Linehaul), OP-15, AV-16 et AV-23. |

### §19 Stratégie de tests

| Réf. | Action | Contenu |
| --- | --- | --- |
| M19-1 | Ajouter | Aux scénarios de non-régression : « AV-21 : aucun colis en ENCR avant le scan du QR Code Maître ; un second scan par un autre livreur est refusé ». |
| M19-2 | Ajouter | « Isolation des workers : un lot de 500 bordereaux en cours ne retarde pas un message `driver-push` au-delà de l'objectif de 2 s » (test de charge k6). |
| M19-3 | Ajouter | « Délais SQL : une requête du compte API dépassant 5 s est interrompue et renvoie une erreur propre, sans laisser de verrou ». |

### §20 Ambiguïtés à valider

| Réf. | Action | Contenu |
| --- | --- | --- |
| M20-1 | Modifier | La phrase « Aucun n'est tranché ici » devient « Les décisions sont consignées dans `docs/open-questions.md` ; la colonne Statut y renvoie ». |
| M20-2 | Ajouter | Une colonne **Statut** (Ouvert, Décidé, Partiel) aux deux tableaux, remplie selon la section 6 ci-dessous. |
| M20-3 | Modifier | « Prochaine étape » : priorités restantes, AV-12 et AV-13 (avant production), puis OP-06 (tarif TG, Linehaul), OP-15, AV-16, AV-23 (étape 1). |

### §21 Annexe de conformité

| Réf. | Action | Contenu |
| --- | --- | --- |
| M21-1 | Ajouter | Une sous-section « Demandes reçues hors cahiers fonctionnels (v1.1) », qui liste F1 à F6 avec leur statut (section 5 ci-dessous). Ne **pas** les ajouter aux « Compléments apportés », qui ne recensent que des fonctions présentes dans les SFD. |

## 5. Recommandations non retenues ou à spécifier d'abord

### Recommandations techniques non retenues

| # | Recommandation | Pourquoi elle n'est pas retenue | Ce qui la remplace |
| --- | --- | --- | --- |
| T2 | PostGIS dès l'étape 0 | Aucun besoin actuel ne l'exige. Le géofencing de 1 km (AV-10, proposition : centre de la délégation et rayon) se calcule par une simple distance. La carte est affichée par MapLibre côté navigateur. Prisma gère mal les types géométriques (SQL manuel obligatoire). Il faudrait aussi changer l'image PostgreSQL (`postgres:18.7-alpine` aujourd'hui). | Distance calculée dans `geo/domain`. **Condition de reprise** : AV-10 tranche pour des contours de délégations (polygones), ou AV-14 impose des calculs de zones côté serveur. L'ajout se fait alors par une migration, sans refonte. |
| T3 | ZPL ou pdf-lib au lieu de Chromium | La charge réelle est d'environ 1 500 fichiers par jour (pointe à 10 par minute, DAT §2), ce que Chromium tient. Le ZPL ne fonctionne qu'avec des imprimantes Zebra ou compatibles, alors que DS-04 exige des étiquettes « compatibles avec toutes les imprimantes thermiques ». Il imposerait aussi un logiciel d'impression local chez chaque marchand. pdf-lib obligerait à coder chaque mise en page à la main, au lieu d'un seul moyen pour une quinzaine de modèles HTML. | Chromium dans le worker lourd, avec une instance réutilisée et un PDF par lot (M4-1). Sortie ZPL en option pour le quai, selon AV-16 (M4-2). |
| T4 | PgBouncer | Le besoin réel est d'environ 80 connexions sur 200 autorisées (§15) : il n'y a pas de manque de connexions. Isoler les usages se fait plus simplement par une limite de connexions par compte PostgreSQL, puisque le DAT prévoit déjà un compte par usage (§11). Le mode transaction de PgBouncer impose aussi des précautions avec les requêtes préparées et les réglages de session. | `CONNECTION LIMIT` par compte et taille de pool par processus (M11-2, M15-1). À revoir si l'on dépasse 4 conteneurs API ou si l'hébergeur limite fortement les connexions. |

### Compléments fonctionnels : à spécifier dans les SFD avant tout ajout au DAT

| # | Demande | Constat | Ce qu'il faut pour l'intégrer |
| --- | --- | --- | --- |
| F1 | **Module 8 : Droppex Wallet et cartes TND** (KYC, cartes, retrait 2FA) | **Non retenu.** Absent des 10 SFD et explicitement écarté par la décision n° 10 (08/12/2026). Activité réglementée (établissement de paiement) qui dépasse une plateforme logistique. Préparer dès l'étape 0 un module qui n'existe dans aucun cahier, c'est construire du code sans règle. | Une décision du maître d'ouvrage qui annule la décision n° 10, un SFD dédié et un avis réglementaire. L'architecture le permettrait plus tard (module isolé derrière `public/`, extractible), sans rien préparer aujourd'hui. |
| F1b | **Compte de cantonnement** dans le grand livre | **Déjà couvert.** Les fonds des marchands sont déjà séparés de la trésorerie de Droppex dans le grand livre (un compte « COD en cours » et « COD disponible » par marchand, distincts du chiffre d'affaires). Un compte bancaire dédié n'est qu'un compte `BANK` de plus, ajouté sans changer le schéma. | Question au comptable dans AV-08 : Droppex a-t-il un compte bancaire distinct pour les fonds des marchands ? (Q-N5) |
| F2 | **Sous-module 7.9 : contrats et kits légaux RH** | **SFD d'abord.** Absent de DS-07 Module 7, qui compte quatre parties. Peut-être prévu dans le cahier « Iberis HR x Droppex », non fourni (AV-26, question ouverte n° 2). Les déclencheurs (alerte J-15 de fin d'essai, non-concurrence de 15 jours, STC) sont des règles métier et légales à écrire. | Fournir le cahier Iberis HR, ou un ajout au DS-07. L'architecture l'accueille sans changement : module `hr`, modèles versionnés dans `platform/documents`, `templates/contract/` existe déjà. Étape 6. |
| F3 | **Rotation des mots de passe tous les 60 jours** | **Non retenu.** Contraire à l'OWASP ASVS niveau 2 visé par le DAT (§11), qui interdit la rotation périodique, et au NIST SP 800-63B. Elle pousse à des mots de passe prévisibles (`Droppex2026!` → `Droppex2027!`). Les rôles sensibles ont déjà la double authentification TOTP (§10). | Ce que propose M10-3. **Repli** si le maître d'ouvrage la maintient (politique interne, ISO 9001) : `password_changed_at` et un paramètre de durée, désactivé par défaut, réservé au personnel du siège et des agences. Exclure les livreurs (PIN sur téléphone enregistré) et les postes partagés (PIN). Le coût technique est faible ; c'est une décision de politique, à consigner. |
| F4 | **Validation des sous-comptes par le Directeur Commercial** | **SFD d'abord.** DS-04 §10 laisse le gérant Pro créer ses sous-comptes sans validation. DS-03 §9.2 ne prévoit qu'une *notification* du Directeur Commercial lors du passage en Pro. Ajouter une validation change un parcours client et les droits. | Une décision qui précise : délai, motif de refus, usage du sous-compte avant validation (création de colis ? bordereaux ?), droit concerné (`crm.*`), notification. Ensuite : statut sur `sub_accounts`, route d'approbation, événement. |
| F5 | **Utilisateurs internes dans le menu RH** | **Retenu, adapté.** Les SFD ne disent pas où se gère le compte de connexion du personnel. Partir de la fiche RH évite les comptes sans dossier d'employé. Choix d'écran, sans nouvelle règle métier. | M10-4 et M13-1. La matrice des rôles reste sous `access` (administration) : la RH crée le collaborateur et son compte, l'Access Management lui attribue ses rôles. À confirmer par le maître d'ouvrage si la RH doit aussi attribuer les rôles (Q-N2). |
| F6 | **Essai Pro Sender de 7 jours, puis 30 DT par mois** | **SFD d'abord.** DS-03 §9.2 cite un bouton « Activer Dropship Pro Sender (Essai / Abonnement) », sans durée ni prix. Aucun SFD ne prévoit d'abonnement : les trois modes de facturation de DS-07 §3.1 n'en parlent pas. Il manque les règles d'argent (TVA, mode de paiement, retenue sur le COD ?) et les règles de retour en Lite (sort des sous-comptes, des utilisateurs, du Trust Score). | Une décision complète, classée Structurante (argent, droits). La colonne `accounts.trial_ends_at` existe déjà ; rien d'autre n'est ajouté avant la décision. Le prix et les durées seront des paramètres (règle d'or 7), pas des valeurs écrites dans le code. |

## 6. Arbitrages à consigner dans `docs/open-questions.md`

À reporter dans la section « Décidées », avec la date de la décision, puis à refléter dans le DAT (section 4 ci-dessus).

| Code | Décision reçue | Statut à consigner | Effet sur le DAT |
| --- | --- | --- | --- |
| AV-24 | 99,5 % de 06h00 à 22h00 ; sauvegardes quotidiennes et PITR de 30 jours, chiffrés et hors site ; base de secours avant le déploiement national | **Décidé** | M15-3, M16-2, M16-5 |
| AV-27 | 500 utilisateurs internes ; environ 700 utilisateurs marchands et Offices en plus | **Décidé** | M2-1 |
| AV-03 | Jamais de suppression physique ; événement compensatoire tracé, motif obligatoire, droit APPROVE | **Décidé** | M12-4 |
| AV-06 | Changement d'opérateur par PIN personnel de 4 à 6 chiffres | **Décidé** | M7-9, M8-3, M10-1 |
| AV-17 | RET_DEP = action menant à TNT1 ou TNT2 ; Livré Chq = LIVR + mode de paiement CHEQUE | **Décidé** | M7-5, M12-2 |
| AV-21 | Aucun colis en ENCR ni hors du dépôt avant le scan du QR Code Maître par le livreur | **Décidé** | M7-8, M8-1, M8-2, M12-1, M14-1, M19-1 |
| OP-19 | Forçage par élévation superviseur seulement, motif obligatoire, trace dans `audit_log`, notification à la RH | **Décidé** | M5-1, M10-2 |
| OP-06 | Supprimer « DOM ONP P » ; ajouter la taille TG ; codes Linehaul TUN-SOU, SOU-MED, SFX-JEN… | **Partiel** : manquent le tarif TG et la liste complète des codes | M7-6, M7-7 |
| AV-12 | Proposition : 10 ans (colis, factures, grand livre, audit, RH) ; photos 2 ans puis archivage froid ; GPS 6 mois | **Ouvert** (« À ajuster ») | M2-2, M16-5 après décision |
| AV-13 | Option A (cloud en Europe et déclaration INPDP) ou B (datacenter agréé en Tunisie) | **Ouvert** (« À voir ») | M16-6, M18-3 |
| OP-15 | Recommandation : suppléments en TTC, décomposés HT/TVA sur la facture | **Ouvert** (« À voir ») | — |
| AV-16, AV-23 | Imprimantes et accès SMS/WhatsApp à fournir au début de l'étape 1 | **Ouvert** (« À fournir ») | — |

## 7. Questions nouvelles à ouvrir dans `docs/open-questions.md`

Classées comme l'exige `CLAUDE.md` : structurantes d'abord.

| # | Priorité | Sujet | Question |
| --- | --- | --- | --- |
| Q-S1 | Structurante | Argent | Essai Pro Sender (F6) : durée, prix, TVA, mode de paiement, et sort des sous-comptes, des utilisateurs et des fonctions Pro au retour en Lite ? |
| Q-S2 | Structurante | Droits | Sous-comptes Pro (F4) : validation par le Directeur Commercial voulue ? Si oui : délai, refus, usage avant validation ? |
| Q-S3 | Structurante | Produit | Module 8 Wallet (F1) : la décision n° 10, qui l'écarte, est-elle maintenue ? |
| Q-N1 | Normale | Sécurité | Rotation des mots de passe (F3) : maintenue malgré l'ASVS ? Si oui, pour quels publics ? |
| Q-N2 | Normale | Droits | Utilisateurs internes (F5) : la RH crée le compte ; l'attribution des rôles reste-t-elle à l'Access Management ? |
| Q-N3 | Normale | Données | Le CIN doit-il être unique entre comptes marchands (un marchand = un CIN) ? Cela fixe l'index sur `cin_hash`. |
| Q-N4 | Normale | Finance | Faut-il alerter quand un même RIB est utilisé par plusieurs marchands ? Cela décide de la colonne `rib_hash`. |
| Q-N5 | Normale | Finance (AV-08) | Droppex a-t-il un compte bancaire distinct pour les fonds des marchands (compte de cantonnement) ? |
| Q-N6 | Normale | RH (AV-26) | Le sous-module 7.9 (contrats, kits légaux) est-il décrit dans le cahier Iberis HR ? |

## 8. Ordre de mise en œuvre conseillé

1. Consigner les décisions (section 6) et les questions (section 7) dans `docs/open-questions.md`.
2. Publier le DAT v1.1 avec les modifications M0 à M21.
3. Dans le code de l'étape 0, seuls trois points découlent directement de cette revue :
   - la séparation des workers par liste de files (`apps/api/src/core/jobs/queues.ts` contient déjà les sept files) ;
   - l'accès « lecture des rapports » distinct, qui vise la base principale par défaut ;
   - les délais SQL par compte PostgreSQL, posés au moment où les comptes PostgreSQL séparés sont créés.
4. Le reste (PIN, `claimed_at`, `payment_method`, TG, `cin_hash`) arrive avec les modules concernés, à l'étape 1.
