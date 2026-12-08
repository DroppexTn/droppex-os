# Droppex OS V5 — Cahier des charges technique final

Dec 4, 2026 (v1.0) · Dec 8, 2026 (v1.1) · @Wassim Assidi

## Objet du document

Ce cahier des charges technique définit **comment construire Droppex OS** pour traiter **10 000 colis par jour**, avec **500 utilisateurs** (chauffeurs inclus) et une flotte de **180 véhicules (150 voitures ou véhicules légers et 30 camions)**. Il sert de référence à l'équipe de développement.

**Sources :** le *Cahier des Charges Technique Unifié V5.0* du 03/12/2026 (cahiers DS-01 à DS-10). Les renvois « §x.y » pointent vers ce cahier. Les fonctionnalités et règles métier viennent toutes de lui : ce document n'en supprime aucune et n'en invente aucune. Les décisions du maître d'ouvrage sur les points ouverts sont consignées dans `docs/open-questions.md` ; ce document les reprend avec l'étiquette **DÉC**.

**Étiquettes utilisées :**

| Étiquette | Signification |
| --- | --- |
| **EF** | Exigence fonctionnelle du cahier (avec son §) |
| **DT** | Décision technique prise ici, avec sa justification |
| **HYP** | Hypothèse de calcul, à confirmer |
| **OPT** | Option facultative, non nécessaire au lancement |
| **AV-xx** | Ambiguïté à valider par le maître d'ouvrage (liste en section 20) |
| **DÉC** | Décision du maître d'ouvrage sur un point OP ou AV, consignée dans `docs/open-questions.md` |

Le vocabulaire métier reste celui du cahier (EXCR, END, RAM, Runsheet, Chef Dépôt, DailyCash…). Les noms techniques (tables, routes d'API) sont en anglais, comme c'est l'usage dans le code.

### Version du document

| Version | Date | Contenu | Statut |
| --- | --- | --- | --- |
| 1.0 finale | 04/12/2026 | Cahier complet : 20 sections et l'annexe de conformité avec les 10 cahiers officiels (DS-01 à DS-10) ; estimation de charge construite à partir du parcours d'un colis ; flotte de 180 véhicules | Validée avec recommandations par le maître d'ouvrage |
| 1.1 | 08/12/2026 | Intégration des arbitrages du maître d'ouvrage (AV-03, AV-06, AV-17, AV-21, AV-24, AV-27, OP-19, OP-06 en partie) et des recommandations techniques retenues après analyse (`revue-recommandations-dat-v1.1.md`) : workers séparés par criticité, garde-fous PostgreSQL, interrupteurs de fonctionnalités, hachage aveugle du CIN, trois branches officielles protégées (`develop`, `staging`, `production`, sans `main`), socle Flotte avancé à l'étape 2. Résumé en section 22 | À confirmer par le maître d'ouvrage |

La version 1.1 remplace la 1.0. Elle est la référence du développement. La mise en production attend encore les décisions AV-12 et AV-13 (section 20).

## 1. Synthèse des choix

**Droppex OS est un monolithe modulaire** : une seule application serveur NestJS, découpée en 18 modules métier, avec **une seule base PostgreSQL** et **un seul Redis**. Trois applications l'utilisent : un portail web clients, un back-office web, et l'application mobile Livreur. Le tout tourne dans Docker Compose derrière Nginx, sur **deux serveurs** en production.

Pourquoi c'est la bonne taille :

- **La charge est modérée.** 10 000 colis par jour donnent environ 80 requêtes par seconde à l'heure la plus chargée (section 2). Un seul serveur d'application et un seul serveur de base de données suffisent largement, avec une grande marge.
- **Le métier exige des opérations « tout ou rien ».** Le débrief financier (§10.7.2) change en une fois l'état des colis, la caisse du livreur, le crédit des marchands et le DailyCash. Dans une seule application et une seule base, c'est une simple transaction.
- **Les trois limites d'un monolithe sont encadrées dès le départ, sans serveur de plus.** Un même environnement d'exécution : deux workers séparés par criticité (section 3), des limites de mémoire et des vérifications de santé sur chaque conteneur (section 16). Une même base : des délais maximum par requête et par verrou, et une limite de connexions par compte PostgreSQL (sections 7 et 15). L'usure de la discipline dans le temps : frontières des modules et absence de dépendance en boucle contrôlées à chaque demande de fusion, branches officielles `develop`, `staging` et `production` protégées (sections 16 et 17).

Les 8 règles d'or :

1. **Un seul module change l'état d'un colis** (module Colis). Chaque changement est tracé dans `parcel_events` (§17.6).
2. **L'argent est tenu dans un grand livre comptable**, sans jamais effacer d'écriture. Montants en millimes entiers (1 DT = 1 000).
3. **Une action métier = une transaction PostgreSQL.**
4. **Les réactions (SMS, alertes, écrans) passent par des événements** enregistrés dans la même transaction, donc jamais perdus.
5. **Le livreur travaille sans réseau** grâce à une file d'actions chiffrée (§7.8), revérifiée par le serveur.
6. **Les droits sont vérifiés par le serveur** : fonction × niveau (Masqué, Lecture, Édition, Validation) × périmètre (agence, compte, Office, soi-même).
7. **Toutes les valeurs « ex. » du cahier sont des paramètres** modifiables (§0.2, §16.2).
8. **Les formats de données sont écrits une seule fois** (Zod) et partagés entre serveur, web et mobile.

**Ajustements par rapport au stack proposé** (détail en section 4) : ajout de **BullMQ** (bibliothèque de tâches de fond qui utilise le Redis déjà prévu, aucun nouveau serveur) ; ajout de l'extension **pg\_trgm** de PostgreSQL pour la recherche tolérante aux fautes ; **Zod** et un générateur de client API pour éviter les doubles saisies de types. RabbitMQ n'est pas retenu. PostGIS, PgBouncer et le rendu ZPL ou pdf-lib des étiquettes ont été étudiés et écartés pour l'instant (section 4).

**Points à valider avant de développer :** la section 20 liste les ambiguïtés, dont les 21 points ouverts du cahier (§19). La plus urgente concerne la flotte : **180 véhicules (150 légers, 30 camions) pour environ 230 tournées de livraison par jour**. À 55 colis au plus par Runsheet (§10.5), 10 000 colis, avec les nouvelles tentatives, demandent environ 230 tournées, sans compter les ramassages et les navettes. Le parc Droppex ne suffit donc que si une partie des livreurs (sous-traitants, extras) utilise son propre véhicule (AV-01).

## 2. Estimation de charge

**10 000 colis par jour produisent, à l'heure la plus chargée, environ 80 requêtes par seconde et environ 25 transactions d'écriture par seconde, pour environ 85 Go de données par an.** Le calcul suit le parcours d'un colis dans l'application, étape par étape (§2.2), et compte ce que chaque étape génère : scans, actions du livreur, documents, écritures, notifications. C'est une charge modérée pour PostgreSQL et NestJS. La difficulté de Droppex OS est donc l'exactitude, pas la puissance. Les hypothèses (HYP) sont à confirmer ; les résultats changent proportionnellement.

### Chiffres imposés

| Grandeur | Valeur |
| --- | --- |
| Colis traités par jour | 10 000 |
| Utilisateurs au total, chauffeurs inclus | 500 |
| Voitures / véhicules légers | 150 |
| Camions | 30 |
| **Flotte totale** | **180 véhicules** |

### Hypothèses de calcul (à confirmer)

| N° | Hypothèse | Base |
| --- | --- | --- |
| HYP-1 | 312 jours d'activité par an | Passage 6 jours sur 7 en zone A (§3.5) |
| HYP-2 | 1,25 passage de livraison par colis en moyenne (20 % de TNT1, 5 % de TNT2) | 3 tentatives au plus (§10.8) |
| HYP-3 | 85 % des colis livrés, 15 % retournés à l'expéditeur | Objectif de taux de livraison supérieur à 82 % (§7.7) |
| HYP-4 | 40 % des colis changent d'agence (navette Linehaul) | Réseau Hub de Sousse + agences (§1.3) |
| HYP-5 | 10 % en Livraison + Échange ; 3 % des livraisons payées par chèque ; 1,1 carton par colis | — |
| HYP-6 | 70 % du volume par environ 80 comptes Pro (90 colis par jour en moyenne), 30 % par environ 400 comptes Lite (7,5 colis par jour) : environ 480 comptes actifs et 700 manifestes de Pick-up par jour | Pro : 30 à 500+ colis par jour (§5.1) ; Lite : 1 à 25 (§4.1) |
| HYP-7 | 60 % des colis saisis par formulaire, 40 % par import Excel ou API | — |
| HYP-8 | 55 colis par Runsheet | Capacité donnée en exemple (§10.5) |
| HYP-9 | Les 500 utilisateurs sont le personnel et les livreurs (environ 230 livreurs, 270 personnes au siège, en agence et au quai). Les marchands, leurs équipes et les Offices sont comptés à part : environ 700 utilisateurs | **Confirmé** par le maître d'ouvrage (AV-27, DÉC) |
| HYP-10 | 2 % des colis font l'objet d'une plainte ; 3 % d'une intervention Live Rescue ou SAV | — |

### Ce que produit chaque étape du parcours d'un colis

La « pointe » vaut 3 fois le débit moyen de la fenêtre horaire, pour absorber les arrivées groupées (camions, retour des livreurs).

| Étape du workflow | Volume par jour | Fenêtre horaire | Débit moyen | Pointe |
| --- | --- | --- | --- | --- |
| 1. Création des colis (EXCR) | 6 000 formulaires + 4 000 par import ou API | 08h00–14h00 | 0,5 par seconde | 1,5 par seconde |
| 2. Bordereaux PDF | 11 000 étiquettes, environ 1 500 fichiers | 08h00–15h00 | 3,5 fichiers par minute | 10 par minute |
| 3. Demande de Pick-up (END) | 700 manifestes L… et leurs PDF | avant 14h00 (RG-OP-01) | 2 par minute | 6 par minute |
| 4. Ramassage (RAM) | 700 scans de manifeste + 5 000 scans unitaires | 09h00–15h00 | 0,3 par seconde | 1 par seconde |
| 5. Réception quai (EDEP) | 11 000 scans de cartons, environ 300 rectifications de taille | 15h00–19h00 | 0,8 par seconde | 2,3 par seconde |
| 6. Tri et ensachage (TRNS) | 4 000 colis, environ 115 sacs scellés | 17h00–22h00 | 0,2 par seconde | 0,7 par seconde |
| 7. Désensachage (RDEP) | 4 000 scans | 06h00–08h00 | 0,6 par seconde | 1,7 par seconde |
| 8. Runsheets (ENCR) | 12 500 passages, environ 230 Runsheets et leurs PDF | 07h00–08h30 | 2,5 par minute | 8 par minute |
| 9. Chargement (Scan-to-Van) | 12 500 scans sur téléphone, puis téléchargement de 230 tournées | 08h00–08h45 | — | 230 téléchargements en 45 min |
| 10. Tournée : résultats du livreur (LIVR, TNT, PRTR, REX) | 12 500 résultats, 1 000 échanges E…, 250 chèques, appels | 08h30–17h00 | synchronisation : 8 requêtes par seconde | 12 par seconde |
| 11. Positions GPS | 230 livreurs × 3 positions par minute | 08h30–17h00 | 11 positions par seconde (4 envois groupés) | — |
| 12. Live Rescue et SAV | 300 interventions, 200 plaintes | 08h30–17h00 | 1 par minute | — |
| 13. Débrief physique | 5 000 scans (colis non livrés et échanges) | 16h30–19h30 | 0,5 par seconde | 1,5 par seconde |
| 14. Débrief financier (ENCS) | 230 sessions, 8 500 colis encaissés | 16h30–19h30 | 1,3 par minute | 4 par minute |
| 15. Retours (PRTR → RTRN → REX) | 1 500 colis, environ 300 lots et 300 codes à 5 lettres | matin | — | — |
| 16. Finance (PAYE) | environ 150 états et virements, 34 000 écritures comptables | journée | — | — |
| 17. Notifications | 2 000 SMS et WhatsApp, 30 000 notifications dans l'application, 1 000 notifications FCM | journée | — | — |
| 18. Inventaire Flash Dépôt | environ 6 000 scans répartis entre les dépôts | soir ou avant 07h00 | — | — |

### L'heure la plus chargée : 16h30–17h30

À cette heure, la réception au quai, le début des débriefs, la fin des tournées et le travail au siège se superposent.

| Source | Requêtes par seconde |
| --- | --- |
| Postes du dépôt (quai, débrief) | 4 |
| Application Livreur (synchronisation, GPS, photos) | 12 |
| Back-office (environ 150 membres du personnel connectés, 1 requête toutes les 5 s) | 30 |
| Portail (environ 300 utilisateurs marchands et Offices connectés, 1 requête toutes les 15 s) | 20 |
| API des boutiques en ligne | 5 |
| Rechargements déclenchés par le temps réel | 10 |
| **Total** | **environ 80** |

Environ 700 connexions temps réel sont ouvertes en même temps. Environ 25 transactions d'écriture par seconde atteignent PostgreSQL, qui en supporte plusieurs centaines sur le serveur de la section 16.

### Volumes stockés par an

| Données | Calcul | Volume |
| --- | --- | --- |
| Colis | 3,1 millions × 2 Ko | 6 Go |
| Journal des colis (`parcel_events`) | environ 10 événements par colis : 31 millions × 300 octets | 9 Go |
| Positions GPS | 414 000 par jour : 129 millions × 80 octets | 10 Go |
| Actions du livreur | 35 000 par jour : 11 millions × 400 octets | 4 Go |
| Grand livre | 34 000 écritures et 100 000 lignes par jour | 5 Go |
| Audit et notifications | environ 80 000 lignes par jour | 9 Go |
| Autres tables | manifestes, Runsheets, tickets, flotte, RH | 4 Go |
| Index | environ 80 % des données | 38 Go |
| **Total base de données** |  | **environ 85 Go par an** |
| Stockage S3 | 2 000 photos par jour × 200 Ko + documents archivés | environ 170 Go par an |

Le disque de 500 Go de la base (section 16) tient environ 4 ans avant archivage. Les grandes tables sont découpées par mois, ce qui permet d'archiver les anciennes données selon les durées de conservation (AV-12). Avec la proposition à l'étude pour AV-12 (colis, grand livre et audit gardés 10 ans ; positions GPS 6 mois), le GPS plafonne vers 5 Go, mais les données gardées 10 ans dépassent le disque vers la 5e année : les partitions mensuelles anciennes sont alors détachées et archivées hors de la base (section 16).

### Conséquences

- **Serveurs.** La configuration de la section 16 garde une marge d'environ 4 fois sur cette pointe. Le test de charge (section 15) la vérifie à 3 fois la charge prévue.
- **Flotte.** Avec 1,25 passage par colis, 12 500 passages à 55 colis font environ 230 tournées par jour. Les 30 camions servent aussi aux navettes et aux gros ramassages (§8.3), et les véhicules en Entretien ou Accidentée sont bloqués (§8.6). Les 150 véhicules légers ne suffisent que si une partie des livreurs utilise son propre véhicule, enregistré comme « Sous-traitant » (§12.4). À confirmer (AV-01).
- **Utilisateurs.** 480 comptes marchands actifs ne tiennent pas dans 500 utilisateurs avec 230 livreurs. Les 500 utilisateurs sont donc internes et les marchands s'ajoutent (AV-27, DÉC).

## 3. Architecture globale

Toutes les applications passent par Nginx pour atteindre un seul serveur NestJS. Ce serveur tourne en trois processus issus du même code : **l'API**, qui répond aux utilisateurs ; le **worker critique**, qui distribue les événements, prévient le livreur et applique les règles horaires ; le **worker lourd**, qui produit les PDF et les fichiers Excel, envoie les SMS et appelle les boutiques en ligne. PostgreSQL est la seule source de vérité. Redis sert au cache, au temps réel et aux files de tâches. Les fichiers vont dans un stockage compatible S3.

```mermaid
flowchart TB
  subgraph CLIENTS[Applications]
    direction LR
    PORTAIL["Portail web<br/>Lite, Pro, Office"]
    BO["Back-office web<br/>Admin Hub, postes dépôt"]
    LIV["Application<br/>Livreur"]
    ECOM["Boutiques<br/>en ligne, API"]
  end

  NGINX["Nginx<br/>HTTPS, sites web, WebSocket"]

  subgraph APP[Serveur NestJS - un seul code]
    direction LR
    API["Processus API<br/>REST + Socket.IO"]
    WCRIT["Worker critique<br/>événements, push livreur,<br/>règles horaires"]
    WHEAVY["Worker lourd<br/>PDF, Excel, SMS,<br/>webhooks"]
  end

  subgraph DATA[Données]
    direction LR
    PG[("PostgreSQL<br/>source de vérité")]
    REDIS[("Redis<br/>cache, temps réel,<br/>files de tâches")]
    S3[("Stockage S3<br/>photos, PDF, Excel")]
  end

  EXT["Services externes<br/>SMS, WhatsApp, e-mail,<br/>FCM, cartes"]

  CLIENTS --> NGINX
  NGINX --> APP
  APP --> DATA
  WCRIT --> EXT
  WHEAVY --> EXT
```

**Comment le lire.** Les flèches indiquent qui appelle qui. Le processus API et les deux workers partagent le même code et les mêmes modules ; seule leur fonction change. Tous les envois externes partent d'un worker : un fournisseur de SMS lent ne ralentit jamais un scan. Les photos du téléphone partent directement vers le stockage S3, par un lien temporaire donné par l'API.

### Répartition sur les serveurs en production

| Serveur | Contient | Pourquoi séparer |
| --- | --- | --- |
| Serveur d'application | Nginx, 2 conteneurs API, 2 conteneurs worker (critique et lourd), Redis | Peut être redémarré ou remplacé sans toucher aux données |
| Serveur de base de données | PostgreSQL seul | Les données ont leur propre machine, leurs sauvegardes et leurs ressources garanties |
| Stockage S3 (service géré ou serveur dédié) | Photos, PDF, fichiers Excel | Volume qui grandit sans limite, sauvegardé à part |

Les deux conteneurs API permettent de mettre à jour l'application sans interruption : on redémarre l'un, puis l'autre. Le dimensionnement de chaque serveur est en section 16.

**Pourquoi deux workers (DT).** Entre 07h00 et 08h30, le rendu des Runsheets et des bordereaux par Chromium occupe le processeur et la mémoire. Dans un worker unique, ce pic pourrait retarder une alerte STOP LIVRAISON (objectif 2 s, §8.6.1) ou la distribution des événements. Les deux workers utilisent la même image et le même code ; une variable d'environnement (`WORKER_QUEUES`) fixe la liste des files que chacun traite (section 9). Les SMS et WhatsApp vont dans le worker lourd, car ils dépendent d'un fournisseur externe lent ; seul FCM est sur le chemin des 2 s.

## 4. Stack technologique définitif

Le stack proposé est **retenu tel quel**. Quatre ajouts seulement, chacun parce qu'il répond à une exigence précise du cahier sans ajouter de serveur : **BullMQ**, **Zod** avec un générateur de client API, l'extension **pg\_trgm** et **Chromium** pour les PDF. RabbitMQ n'est pas retenu.

### Stack retenu

| Couche | Technologie | Rôle précis | Justification |
| --- | --- | --- | --- |
| Web | React, Vite, TypeScript | Portail clients et back-office | Applications derrière connexion : pas besoin de rendu serveur |
| Web | TanStack Query | Toutes les données venant du serveur | Cache, rafraîchissement, invalidation par le temps réel |
| Web | Zustand | Petits états locaux : session, mode sombre, saisie du poste de scan | Léger ; Redux serait un doublon de TanStack Query |
| Web | shadcn/ui, Tailwind CSS | Composants et style | Composants accessibles, code dans le projet |
| Web | React Router, React Hook Form, TanStack Table, Recharts, i18next | Navigation, formulaires, grands tableaux, graphiques, traductions | Besoins directs du cahier (tableaux filtrables, tableaux de bord, formulaires denses) |
| Serveur | Node.js LTS, NestJS, TypeScript | API et worker | Modules NestJS = modules métier ; contrôles de droits intégrés |
| Serveur | Prisma | Schéma, migrations, requêtes | Schéma lisible, types générés. SQL manuel pour les verrous, contraintes et partitions |
| Base | PostgreSQL (version stable récente) | Toutes les données | Transactions, verrous, contraintes, partitionnement |
| Base | Extension pg\_trgm | Recherche globale (nom, téléphone) et correction des délégations mal écrites à l'import (§4.3, §5.9) | Dans PostgreSQL, rien à installer en plus |
| Temps réel | Socket.IO, avec l'adaptateur Redis | Mises à jour des écrans et du téléphone | Salles par agence, compte, livreur ; reconnexion automatique |
| Cache et tâches | Redis (une seule instance) | Cache, temps réel, files de tâches, limites de requêtes | Configuré pour ne jamais effacer de données (pas d'éviction, sauvegarde sur disque) ; les clés de cache ont toutes une durée de vie |
| Tâches de fond | BullMQ | Files, tâches différées et programmées, nouvelles tentatives, file des échecs | Bibliothèque qui utilise le Redis existant ; couvre tous les besoins de RabbitMQ ici |
| Contrats | Zod + Orval | Formats définis une fois ; client API et hooks TanStack Query générés | Évite les types recopiés à la main entre serveur, web et mobile |
| Mobile | React Native, Expo | Application Livreur | Même langage ; mises à jour rapides de toute la flotte |
| Mobile | Firebase Cloud Messaging | Notifications prioritaires : STOP LIVRAISON, COD modifié, nouveau Pick-up | Standard Android ; iOS passé par APNs via FCM si besoin |
| Mobile | expo-sqlite avec SQLCipher, expo-secure-store | Base locale chiffrée et file d'actions hors réseau | Exigé par §7.8 |
| Mobile | react-native-vision-camera | Scanner de codes-barres et QR | Utilise ML Kit, cité au §7.8 ; lampe ; décodage rapide |
| Mobile | expo-location | GPS en arrière-plan (20 s, pause après 5 min d'arrêt) | Exigé par §7.8 |
| Fichiers | Stockage compatible S3 | Photos, PDF, Excel | Liens temporaires, versions, sauvegarde séparée |
| Documents | Chromium sans écran (Playwright) dans le worker lourd ; bwip-js pour les codes-barres | PDF : bordereaux A4 et thermiques, manifestes, Runsheets, factures, contrats, reçus | Un seul moyen pour environ 15 modèles HTML ; une seule instance de Chromium, réutilisée (jamais un lancement par document) ; un PDF par lot d'étiquettes, jamais un par étiquette |
| Documents (**OPT**) | Sortie ZPL | Mini-tickets du quai | Seulement si AV-16 révèle des imprimantes Zebra au Hub ; les bordereaux restent en PDF, lisibles par toutes les imprimantes thermiques (DS-04) |
| Excel | ExcelJS | Import Upload File Droppex.xlsx, export Etat\_Client.xlsx | Besoin direct (§4.8, §11.2) |
| Cartes | MapLibre GL | Carte Live, positions livreurs, points relais | Libre ; fournisseur de fonds de carte à choisir (AV-14) |
| Infra | Docker, Docker Compose, Nginx | Exécution et déploiement | Simple, suffisant pour deux serveurs |
| Suivi | Sentry ; journaux pino | Erreurs (serveur, web, mobile) ; journaux techniques | Indispensable pour une application terrain |
| Suivi | Prometheus et Grafana | Mesurer les objectifs 0,2 s et 2 s, la file de tâches, les connexions | Deux conteneurs légers sur le serveur d'application |
| Outils | pnpm, Turborepo, ESLint, Prettier, Vitest, Jest (mobile), Playwright, Maestro | Dépôt unique, qualité, tests | Section 17 et 19 |

### Briques étudiées et non retenues

Ces briques ont été proposées lors de la validation de la v1.0. Elles ne sont pas retenues aujourd'hui, pour les raisons ci-dessous ; la dernière colonne dit quand les reconsidérer.

| Brique | Raison | À reconsidérer si |
| --- | --- | --- |
| PostGIS | Aucun besoin actuel : le géofencing de 1 km (AV-10, centre de la délégation et rayon) est un simple calcul de distance ; la carte est affichée par MapLibre dans le navigateur ; Prisma gère mal les types géométriques ; il faudrait changer l'image PostgreSQL | AV-10 retient les contours des délégations (polygones), ou AV-14 impose des calculs de zones sur le serveur. L'ajout se fait par une migration, sans refonte |
| PgBouncer | Environ 80 connexions utilisées sur 200 autorisées (section 15) : pas de manque. L'isolation des usages est obtenue par une limite de connexions par compte PostgreSQL (section 11). Le mode transaction de PgBouncer impose des précautions (requêtes préparées, réglages de session) | Plus de 4 conteneurs API, ou un hébergeur qui limite fortement les connexions |
| ZPL ou pdf-lib à la place de Chromium | La charge (environ 1 500 fichiers par jour, pointe à 10 par minute, section 2) est tenue par Chromium. Le ZPL ne fonctionne qu'avec des imprimantes Zebra ou compatibles, alors que DS-04 demande des étiquettes compatibles avec toutes les imprimantes thermiques, et il imposerait un logiciel d'impression chez chaque marchand. pdf-lib obligerait à coder chaque mise en page à la main | Le test de charge montre que Chromium ne tient pas l'objectif « 100 bordereaux en moins de 30 s » |
| Service externe d'interrupteurs de fonctionnalités | Le service `settings` suffit (section 6) | — |

## 5. Modules métier et interactions

Le serveur compte **18 modules métier** et **3 services de plateforme** (audit, documents, paramètres). Chaque module possède ses tables et ne les partage pas en écriture. Un module en appelle un autre uniquement par sa « façade » publique, ou réagit à ses événements.

### Les modules et leurs responsabilités

| Module (dossier) | Applications concernées | Responsabilités | Règles métier portées |
| --- | --- | --- | --- |
| `identity` | Toutes | Utilisateurs, rôles, droits à 4 niveaux, périmètres, sessions, codes SMS, clés d'API, validation superviseur | §5.2, §6.3, §17.6, §3.3 |
| `accounts` | M6 Access Management, Dropship, Office | Comptes marchands Lite/Pro, sous-comptes et logos, adresses de ramassage, catalogue, tarifs, mode de facturation, RIB, paramétrage des Offices, cycle d'inactivité | §4.2, §4.10 RG-LITE-15J, §5.9, §6.2, §14.1 |
| `crm` | M6 | Prospects, contrat PDF, affiliés et codes promo, alertes upsell et baisse de volume | §14.1, §14.2 F-14, §5.9 |
| `geo` | Toutes | 24 gouvernorats, délégations, localités, agences, circuits, zones A/B/C et jours d'ouverture, calcul de la route d'un colis, géocodage progressif | §3.5 |
| `shipments` | Dropship, Office, TMS | Colis S…, cartons, échange E…, calcul des frais, **seule machine à états du colis**, journal `parcel_events`, Trust Score, import Excel, Smart Paste | §2.1–§2.3, §3.1–§3.4 F-01, §4.5, §5.3 |
| `pickup` | Dropship, Office, M2.1, Livreur | Manifestes L…, console de dispatch Pick-up, affectation, ordre de mission, Pick-up impossible | §8.3 F-02, §10.2 RG-OP-01, RG-OP-02 |
| `hub` | M2.2, M2.3, TMS | Réception quai, rectification de taille, tri assisté, emplacements, sacs L-SAC / L-PAL, scellés, Bon de Traction, désensachage, colis manquant, Inventaire Flash, outils Search / Bulk update / Parcel manifest | §3.6, §8.4, §8.5, §8.8.2, §8.9, §10.3, §10.4 |
| `lastmile` | M2.4, M2.5, Livreur | Runsheet Builder et ses 5 conditions, blocage d'une 3e sortie sans confirmation téléphonique après TNT2 (§10.8), Runsheet PDF, ordre des arrêts, suivi en direct, transferts, actions du livreur, positions GPS, profils livreurs | §8.6, §10.5, §10.6, §7 |
| `debrief` | M2.6, M2.7, Livreur, Office | Débrief physique et financier, Fast-Pass, caisse livreur, chèques CHQ\_\*, écarts, LITIGE LIVREUR, DailyCash, caisse des bureaux, versements | §2.4, §7.6, §8.7 F-03 à F-07, §10.7 |
| `returns` | M2.8, Dropship, Office, Livreur | Préparation des retours, lots L-RET, code à 5 lettres, REX, Bon de Réception Retour | §4.7, §5.6, §8.8.1, §10.8 |
| `offices` | Droppex Office | Envoi au guichet, dépôt des marchands, stock relais, retrait par code ou CIN, 3 compteurs de caisse, commissions | §6 |
| `finance` | M3, Bank | Grand livre, 3 modes de facturation, Pack Prépayé, états F…, Etat\_Client.xlsx, factures, virements, avoirs, rapprochement des versements | §11, F-13, F-15, F-16 |
| `care` | M5, Dropship, Office, Livreur | Plaintes P…, moteur SLA, cockpit agent, modifications à chaud, annulation, échanges non reçus, perte et avarie, Live Rescue | §13, §5.5, RG-SAV-ANNL |
| `fleet` | M4, Livreur | Véhicules et documents, fournisseurs, entretiens, prix carburant, kilométrage et carburant, amendes, récidivistes | §12, RG-FLT-01, RG-CARB-01, F-08 à F-12 |
| `hr` | M7 | Dossiers, organigramme, congés et disponibilité, moteur de paie et décompte sous-traitants (CNSS, IRPP, CSS, avances, retenues), primes forcées, fiches de paie, évaluations périodiques, enquêtes internes, tableaux de bord RH (turnover, absentéisme, masse salariale par agence), relations employés et discipline | §15, RG-RH-OP-01, RG-PAIE-FORCE |
| `notifications` | Toutes | SMS, WhatsApp, e-mail, FCM, centre de notifications, historique d'envoi | §17.7, §17.8 |
| `integrations` | Pro Sender | API publique, clés d'API, Shopify, WooCommerce, PrestaShop, webhooks | §5.9, §17.7 |
| `control-tower` | M1, M2.5, tableaux de bord | Indicateurs temps réel et analyses (tables de synthèse mises à jour par événements) | §9, §4.4 |
| `platform` (audit, documents, settings) | Toutes | Journal d'audit, création PDF/Excel et stockage, paramètres datés du §16.2 | §16, §17.6, §18.2 |

### Qui peut appeler qui

```mermaid
flowchart BT
  PLAT["identity, geo, notifications, platform"]
  ACC["accounts, crm"]
  SHP[shipments]
  FLT[fleet]
  HR[hr]
  FIN[finance]
  PCK[pickup]
  HUB[hub]
  LMI[lastmile]
  RET[returns]
  OFF[offices]
  DEB[debrief]
  CARE[care]
  INT[integrations]
  ACC --> PLAT
  FLT --> PLAT
  HR --> PLAT
  SHP --> ACC
  FIN --> SHP
  PCK --> SHP
  HUB --> SHP
  RET --> HUB
  LMI --> HUB
  LMI --> HR
  LMI --> FLT
  OFF --> FIN
  DEB --> LMI
  DEB --> FIN
  CARE --> LMI
  CARE --> FIN
  INT --> PCK
```

Une flèche signifie « peut appeler la façade de ». Il n'y a jamais de boucle. La RH et la Flotte n'appellent pas les opérations : elles reçoivent ce dont elles ont besoin par événements. Le module `control-tower` ne fait que lire des événements.

### Les échanges entre modules (§1.4)

| De | Vers | Contenu | Moyen |
| --- | --- | --- | --- |
| Dropship, Office | `pickup` puis `shipments` | Manifeste L… : colis en END, visibles dans Active Parcel de l'agence de l'expéditeur | Appel direct, même transaction |
| Application Livreur | `lastmile` puis `shipments` | Scans LIVR, Livré Chq, E…, TNT1 avec motif | Synchronisation, puis événement vers les écrans du Chef Dépôt et du marchand |
| Live Rescue, SAV (`care`) | Application Livreur | Modification d'adresse, téléphone, COD, annulation : écran verrouillé ou mis à jour en moins de 2 s | Appel à `shipments`, puis Socket.IO + FCM |
| `hr` | `lastmile` | Livreur en congé ou malade : « Indisponible » | Lecture via la façade au moment de la validation du Runsheet |
| `fleet` | `lastmile` | Véhicule en Entretien ou Accidentée : livreur grisé ; catégorie du véhicule = capacité | Lecture via la façade |
| Application Livreur | `fleet` | Kilométrage, photo du compteur, ticket carburant | Synchronisation |
| `debrief` | `finance` | Colis ENCS, DailyCash, versement bancaire | Appel direct, même transaction |
| `debrief` | `hr` | LITIGE LIVREUR, dette d'écart de caisse | Événement |
| `fleet` | `hr`, Livreur | Amende : retenue sur salaire ou déduction sous-traitant, notification avec photo du PV | Événement |
| `care` (perte validée) | `finance` | Avoir client et imputation au responsable | Appel direct |
| `care` (comportement employé) | `hr` | Ticket inscrit, impact sur la prime qualité | Événement |
| `finance` | Dropship Bank | États F…, Etat\_Client.xlsx, FACTURE Droppex.pdf | Lecture par l'API |
| `accounts` | Tous | Comptes, Offices, mode de facturation, tarifs | Lecture via la façade (avec cache) |
| Opérations | `hr` (paie) | Nombre exact de colis livrés et encaissés sur la période | Événements cumulés |
| `lastmile` | `fleet` | Qui conduisait quel véhicule quel jour (pour les amendes, §12.7) | Événement « Runsheet validé » |
| `lastmile` | `hr` | Livreur indisponible affecté quand même par élévation superviseur : notification à la RH (OP-19, DÉC) | Événement |

## 6. Architecture backend

Un seul code NestJS démarre de deux façons : `main.api.ts` (API REST et Socket.IO) et `main.worker.ts` (tâches de fond). Le worker tourne dans deux conteneurs, critique et lourd, qui ne diffèrent que par la liste des files qu'ils traitent (section 9). Tous les modules ont la même forme. Une requête suit toujours le même chemin : contrôle d'identité, contrôle du droit, validation des données, action métier dans une transaction, réponse.

### Le chemin d'une requête

1. **Nginx** reçoit la requête HTTPS et la transmet à un conteneur API.
2. **Contrôle d'identité** : le jeton d'accès est vérifié.
3. **Contrôle du droit** : la route déclare la fonction et le niveau exigés, par exemple `@Permission('ops.runsheet', 'WRITE')`. Sans droit : refus 403.
4. **Anti-doublon** : si la requête porte un en-tête `Idempotency-Key` déjà vu, la première réponse est renvoyée telle quelle.
5. **Validation** : le corps est vérifié avec son schéma Zod ; un champ inconnu est refusé.
6. **Action métier** (un fichier par action) dans une transaction : lecture avec le filtre de périmètre, règles du domaine, écritures, événement ajouté à la table `outbox`.
7. **Réponse** : les champs que l'utilisateur n'a pas le droit de voir sont retirés.
8. Après validation de la transaction, le worker critique distribue l'événement (section 9).

### Forme d'un module

| Dossier | Contenu | Règle |
| --- | --- | --- |
| `public/` | Façade (interface des commandes et lectures offertes aux autres modules) et types d'événements | Seul dossier importable par un autre module |
| `api/` | Contrôleurs REST, gestionnaires Socket.IO, conversion requête → commande | Aucune règle métier |
| `application/` | Une action métier par fichier, gestionnaires d'événements, tâches | Orchestration et transaction |
| `domain/` | Règles pures : machines à états, calculs, contrôles, erreurs métier | Pas de NestJS, pas de Prisma, pas d'horloge système |
| `infrastructure/` | Accès Prisma, appels externes | Seul endroit qui touche la base |
| `ownership.json` | Liste des tables du module | Vérifié par un test |
| `CLAUDE.md` | Objectif, règles, pièges du module | Lu par Claude Code |

Les modules simples de gestion de fiches (fournisseurs, CRM, paramètres) peuvent garder `domain/` presque vide. Les modules qui portent des règles fortes (`shipments`, `pickup`, `hub`, `lastmile`, `debrief`, `returns`, `offices`, `finance`, `care`) doivent mettre toutes leurs règles dans `domain/`.

### Arborescence du serveur

```text
apps/api/
├─ src/
│  ├─ main.api.ts                 démarrage API (REST + Socket.IO)
│  ├─ main.worker.ts              démarrage worker : files listées dans WORKER_QUEUES ; relais de l'outbox
│  │                              dans le worker critique seulement
│  ├─ app.module.ts
│  ├─ core/
│  │  ├─ config/                  lecture et validation des variables d'environnement
│  │  ├─ auth/                    jetons, garde d'identité, garde de droits, décorateurs @Permission, @Scope
│  │  ├─ scope/                   filtre de périmètre (agence, compte, sous-compte, Office, soi-même)
│  │  ├─ database/                client Prisma, transaction partagée entre modules (nestjs-cls) ;
│  │  │                           accès « lecture des rapports » distinct (section 15)
│  │  ├─ idempotency/             intercepteur Idempotency-Key
│  │  ├─ events/                  écriture dans outbox, distribution, anti-doublon des consommateurs
│  │  ├─ realtime/                passerelle Socket.IO, salles, adaptateur Redis
│  │  ├─ jobs/                    files BullMQ, tâches programmées
│  │  ├─ errors/                  format d'erreur unique (codes stables)
│  │  ├─ clock/                   horloge injectable, fuseau Africa/Tunis
│  │  ├─ money/                   millimes, formatage 0,000 DT
│  │  └─ logging/                 pino, identifiant de corrélation, masquage des données personnelles
│  └─ modules/
│     ├─ identity/  accounts/  crm/  geo/
│     ├─ shipments/
│     │  ├─ shipments.module.ts
│     │  ├─ public/
│     │  │  ├─ shipments.facade.ts     createParcel, transition, applyModification, getParcel...
│     │  │  └─ events.ts              parcel.created, parcel.state_changed, parcel.modified...
│     │  ├─ api/
│     │  │  ├─ parcels.controller.ts
│     │  │  ├─ parcel-import.controller.ts
│     │  │  └─ scan.controller.ts      recherche rapide pour le quai (objectif 0,2 s)
│     │  ├─ application/
│     │  │  ├─ create-parcel.command.ts
│     │  │  ├─ transition-parcel.command.ts
│     │  │  ├─ rectify-size.command.ts
│     │  │  ├─ import-parcels.job.ts
│     │  │  └─ ...
│     │  ├─ domain/
│     │  │  ├─ parcel-state-machine.ts  table des transitions du §2.2 et leurs contrôles
│     │  │  ├─ pricing.ts              F-01, assurance facturée si livré
│     │  │  ├─ multi-carton-lock.ts    §3.4
│     │  │  └─ errors.ts
│     │  ├─ infrastructure/
│     │  │  └─ parcel.repository.ts
│     │  ├─ ownership.json
│     │  ├─ CLAUDE.md
│     │  └─ __tests__/
│     ├─ pickup/  hub/  lastmile/  debrief/  returns/  offices/
│     ├─ finance/  care/  fleet/  hr/
│     ├─ notifications/  integrations/  control-tower/
│     └─ platform/  (audit/, documents/, settings/)
├─ prisma/
│  ├─ schema/                     un fichier .prisma par module
│  ├─ migrations/
│  ├─ sql/                        requêtes SQL manuelles (verrous, rapports)
│  └─ seed/                       24 gouvernorats, délégations, agences, rôles, droits, paramètres
├─ templates/                    modèles HTML des PDF
│  ├─ label-a4/  label-a4-eco/  label-thermal-10x10/  label-thermal-10x15/  label-office/
│  ├─ manifest/  runsheet/  traction/  return-receipt/  debrief-receipt/  rectification-ticket/
│  └─ invoice/  statement/  contract/  payslip/
├─ test/                         configuration des tests d'intégration (base réelle), fabriques, fausse horloge
└─ Dockerfile
```

### Règles techniques du serveur

- **Erreurs** : format unique `application/problem+json` avec un `code` stable (par exemple `PARCEL_TRANSITION_NOT_ALLOWED`, `RUNSHEET_BLOCKED_DRIVER_ON_LEAVE`). Jamais de détail technique dans la réponse.
- **Heure** : toujours par l'horloge injectable, en heure de Tunisie pour les règles (cut-off 14h00, J+15, etc.). Les tests utilisent une fausse horloge.
- **Paramètres** : toute valeur « ex. » du §16.2 est lue par le service `settings` (avec cache), jamais écrite en dur.
- **Contrôle des frontières** : une règle ESLint interdit d'importer autre chose que le dossier `public/` d'un autre module, et une autre (`import/no-cycle`) refuse toute dépendance en boucle. Un test compare les tables utilisées par chaque module à son `ownership.json`. Cette isolation permet, si un jour c'est nécessaire, d'extraire un module dans son propre conteneur.
- **Interrupteurs de fonctionnalités (DT)** : un paramètre `features.<fonction>.enabled` du service `settings`, avec un périmètre (global ou agence) et une date d'effet. Il sert à ouvrir une nouvelle fonction agence par agence, pour les journées pilotes (section 19), sans redéploiement. Quand une fonction est coupée, ses routes répondent 403 avec le code `FEATURE_DISABLED` et les écrans la masquent. Limites : un interrupteur ne coupe jamais une fonction dont dépend un flux d'argent ou d'état déjà en cours (débrief, machine à états, grand livre), et il ne remplace ni les droits ni l'offre (section 10).

## 7. Modèle de données PostgreSQL

Une seule base PostgreSQL, avec **un schéma (espace de noms) par module** : `shipments`, `finance`, `fleet`, etc. Environ 90 tables au total. Le cœur est la table `parcels` : presque tout s'y rattache. Ci-dessous : les conventions, le schéma des relations principales, puis les tables de chaque module avec leurs colonnes importantes. Le schéma Prisma complet sera écrit au début du développement, à partir de cette section.

### Conventions communes à toutes les tables

| Sujet | Règle |
| --- | --- |
| Clé primaire | `id` de type UUID version 7 (classé dans le temps, index compacts) |
| Références métier | `ref` unique : lettre + 10 chiffres (§2.3), générée par une séquence PostgreSQL par préfixe (S, E, L, L-RET, L-SAC, L-PAL, P, R, F) |
| Montants | Colonnes `*_millimes` de type `BIGINT` (1 DT = 1 000). Jamais de nombre à virgule |
| Dates | `TIMESTAMPTZ` stocké en UTC ; `business_date` (DATE, heure de Tunisie) quand on regroupe par journée |
| Colonnes système | `created_at`, `updated_at`, `created_by` ; `version` (entier) sur les objets modifiés par plusieurs personnes ; `archived_at` pour les fiches archivables |
| Codes fixes du cahier | Énumérations PostgreSQL : états du colis, CHQ\_\*, états de plainte et de véhicule |
| Listes modifiables | Tables de référence : types de marchandise, catégories de dépenses, types d'intervention, types d'amende, types de plainte avec leurs délais |
| Données très sensibles | Colonnes `*_enc` chiffrées par l'application : RIB, CIN, salaires, n° CNSS. Quand il faut rechercher une valeur chiffrée ou contrôler son unicité, une colonne `*_hash` porte un HMAC-SHA256 de la valeur normalisée, calculé avec une clé distincte de la clé de chiffrement (section 11) |
| Fichiers | Jamais dans la base : une ligne dans `platform.files` pointe vers le stockage S3 |
| Journaux volumineux | `parcel_events`, `driver_positions`, `audit_log`, `notifications` : partitionnés par mois |

### Garde-fous d'exécution (DT)

Une requête lente ou un verrou oublié ne doit jamais bloquer le quai ou le débrief. Les délais sont réglés **par compte PostgreSQL** (`ALTER ROLE … SET …`), pas dans le code :

| Compte PostgreSQL | `statement_timeout` | `lock_timeout` | `idle_in_transaction_session_timeout` |
| --- | --- | --- | --- |
| Application (API et workers) | 5 s | 3 s | 30 s |
| Lecture des rapports et exports | 30 s | 3 s | 30 s |
| Migrations | aucun | 10 s | — |
| Sauvegardes | aucun | — | — |

Une action connue pour être plus longue relève le seuil dans sa propre transaction (`SET LOCAL statement_timeout`), avec un commentaire qui en donne la raison. Un dépassement renvoie une erreur propre et annule la transaction : rien n'est enregistré à moitié.

### Relations principales

```mermaid
erDiagram
  BRANCHES ||--o{ CIRCUITS : decoupe
  DELEGATIONS }o--|| BRANCHES : rattachee
  ACCOUNTS ||--o{ SUB_ACCOUNTS : possede
  ACCOUNTS ||--o{ PARCELS : expedie
  OFFICES ||--o{ PARCELS : cree_au_guichet
  PARCELS ||--o{ CARTONS : contient
  PARCELS ||--o| EXCHANGE_ITEMS : echange
  PARCELS ||--o{ PARCEL_EVENTS : historique
  MANIFESTS ||--o{ MANIFEST_LINES : liste
  MANIFEST_LINES }o--|| PARCELS : concerne
  BAGS ||--o{ BAG_LINES : contient
  BAG_LINES }o--|| PARCELS : concerne
  TRACTIONS ||--o{ BAGS : transporte
  RUNSHEETS ||--o{ RUNSHEET_LINES : arrets
  RUNSHEET_LINES }o--o| PARCELS : livre
  RUNSHEETS }o--o| COURIER_PROFILES : affecte_a
  RUNSHEETS }o--|| VEHICLES : utilise
  RUNSHEETS ||--o| DEBRIEF_SESSIONS : cloture
  PARCELS ||--o| CHEQUES : paye_par
  RETURN_LOTS ||--o{ RETURN_LOT_ITEMS : contient
  RETURN_LOT_ITEMS }o--o| PARCELS : retourne
  TICKETS }o--o| PARCELS : concerne
  TICKETS }o--o| MANIFESTS : concerne
  STATEMENTS ||--o{ STATEMENT_LINES : detaille
  STATEMENT_LINES }o--|| PARCELS : facture
  STATEMENTS ||--o| INVOICES : produit
  JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : equilibre
  JOURNAL_LINES }o--|| LEDGER_ACCOUNTS : mouvemente
  EMPLOYEES ||--o| COURIER_PROFILES : est
  VEHICLES ||--o{ FUEL_ENTRIES : consomme
  VEHICLES ||--o{ FINES : recoit
  FINES }o--o| EMPLOYEES : imputee_a
```

### Tables par module

#### geo — référentiel géographique (§3.5)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `governorates` | code, name | 24 lignes |
| `delegations` | name, center\_lat, center\_lng | → governorate ; → branch de rattachement ; → circuit par défaut |
| `localities` | name, postal\_code | → delegation |
| `branches` | code, name, kind (HUB, AGENCY), address, lat, lng | Hub Central Sousse et agences |
| `circuits` | code, name, zone (A, B, C) | → branch |
| `circuit_open_days` | weekday | → circuit ; bloque l'affectation zone C les jours fermés |
| `linehaul_routes` | code, origin, destination | → branches. Codes connus : TUN-SOU, SOU-MED, SFX-JEN (OP-06, DÉC) ; liste complète à fournir |

#### identity — utilisateurs et droits

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `users` | audience (STAFF, DRIVER, MERCHANT, OFFICE), email, phone, password\_hash, pin\_hash, pin\_attempts, pin\_locked\_until, status, mfa\_secret\_enc, last\_login\_at | → employee, account ou office selon l'audience. Le compte d'un membre du personnel est créé depuis sa fiche RH. PIN de 4 à 6 chiffres pour les postes partagés et le téléphone du livreur (AV-06, DÉC) |
| `roles` | name, audience, is\_system | → account (rôles créés par un gérant Pro) |
| `role_permissions` | feature\_key, level (HIDDEN, READ, WRITE, APPROVE) | → role ; unique (role, feature) |
| `user_roles` | — | → user, role |
| `user_scopes` | scope\_type (GLOBAL, BRANCH, ACCOUNT, SUB\_ACCOUNT, WAREHOUSE, OFFICE, SELF), scope\_id | → user |
| `sessions` | refresh\_hash, family\_id, expires\_at, revoked\_at | → user, device |
| `devices` | platform, fcm\_token, registered\_at, revoked\_at | → user (téléphones des livreurs) |
| `otp_challenges` | purpose, target, code\_hash, expires\_at, attempts | Codes 4 chiffres et 5 lettres |
| `api_keys` | prefix, key\_hash, scopes, revoked\_at | → account |
| `elevations` | action, object\_ref, reason, expires\_at, used\_at | → supervisor user ; validation « mot de passe superviseur » |

#### accounts et crm — clients, Offices, commercial (§14, §6.2)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `accounts` | offer (LITE, PRO), owner\_name, legal\_name, business\_name, address, postal\_code, phone1, phone2, email, patente, rne, cin\_enc, cin\_hash, fiscal\_type, client\_type, billing\_mode (DIRECT, MONTHLY, PREPAID), prepaid\_balance, rib\_enc, status, last\_login\_at, trial\_ends\_at | → branch, governorate, delegation |
| `sub_accounts` | business\_name, logo\_file\_id | → account |
| `pickup_addresses` | label, address, lat, lng | → account, sub\_account, delegation, branch |
| `tariffs` | delivery\_cost\_millimes, medium\_supplement, large\_supplement, xlarge\_supplement (taille TG), return\_cost\_millimes, valid\_from | → account ou office (dépend de OP-07). Taille TG ajoutée (OP-06, DÉC) ; montant du supplément TG à fournir |
| `catalogue_items` | name, category, size, default\_cod\_millimes | → account |
| `offices` | owner\_name, legal\_name, business\_name, patente, rne, cin\_enc, cin\_hash, address, lat, lng, phones, email, commission\_created, commission\_dropoff, commission\_handover, cash\_ceiling\_millimes | → branch, livreur attitré |
| `prospects`, `contracts`, `affiliates`, `referrals` | pipeline, PDF du contrat, code promo, clients parrainés, palier | → account, user commercial |

#### shipments — colis (§2, §3, §4.5, §6.5)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `parcels` | ref S…, order\_id, recipient\_name, phone1, phone2, address\_note, cod\_millimes, size\_declared, size\_actual (P, M, G, TG ; OP-06, DÉC), delivery\_fee\_millimes, insurance, service (DELIVERY, DELIVERY\_EXCHANGE, PICKUP\_RETURN), cartons\_count, remark, opening\_allowed, fragile, time\_slot, delivery\_mode (HOME, OFFICE), fees\_payer, cod\_payout\_mode, **state**, state\_at, payment\_method (CASH, CHEQUE ; renseigné au passage en LIVR, AV-17, DÉC), attempts, reschedule\_date, last\_scan\_at, priority\_flag (« Prioritaire », §13.2), frozen (gel en cas d'avarie, §13.2), pickup\_check (RAM « sous réserve de pointage quai » ou « pointé contradictoirement », §8.3), version, deleted\_at | → account, sub\_account, office créateur, walk\_in\_sender, governorate, delegation, goods\_type, origin et destination branch, circuit, manifest, runsheet, return\_lot. COD ≥ 0 ; cartons de 1 à 10 |
| `cartons` | index (n), total (N), ref S…-n/N | → parcel ; unique (parcel, index) |
| `carton_scans` | scanned\_at | → carton, branch ; alimente le verrou multi-cartons |
| `exchange_items` | ref E…, description (obligatoire), status, photo\_file\_id | → parcel (un seul), return\_lot |
| `parcel_events` | from\_state, to\_state, event\_type (dont CORRECTION, AV-03), reason, lat, lng, data, occurred\_at | → parcel, user, driver, branch. **Ajout seulement**, partitionnée par mois |
| `walk_in_senders` | phone, name, cin\_or\_tax\_id\_enc, cin\_or\_tax\_id\_hash, address | Expéditeurs de passage à l'Office |
| `recipient_profiles` | phone (clé), last\_lat, last\_lng, delivered, refused, unreachable | Géocodage progressif et Trust Score (AV-11) |
| `import_batches` | status, rows\_ok, rows\_error, report\_file\_id | → account, fichier importé |

#### pickup, hub, lastmile — opérations physiques (§8, §10)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `manifests` | ref L…, status (EN\_ATTENTE\_AFFECTATION, AFFECTE, EN\_COURS\_COLLECTE, RAMASSE, ECHEC\_RAMASSAGE, §10.2.1), requested\_at, planned\_date, vehicle\_recommendation, closed\_at, gap\_count | → account, sub\_account ou office, pickup\_address, branch, driver |
| `manifest_lines` | status (EXPECTED, COLLECTED, MISSING, ADDED) | → manifest, parcel ; unique (manifest, parcel) |
| `pickup_attempts` | result, photo\_file\_id, lat, lng, at | → manifest, driver (preuve de Pick-up impossible) |
| `locations` | zone (Z-QUAI-IN, Z-TRI-CIRC, Z-TRI-HUB, Z-INST-CAG, Z-RET-MARCH, Z-LITIGE), code, qr | → branch |
| `size_rectifications` | from\_size, to\_size, fee\_delta\_millimes, photo\_file\_id | → parcel, user |
| `bags` | ref L-SAC… ou L-PAL…, status (OPEN, SEALED, DEPARTED, RECEIVED), seal\_number, capacity | → origin et destination branch, traction |
| `bag_lines` | loaded\_at, unloaded\_at | → bag, parcel ; un colis dans un seul sac ouvert |
| `tractions` | ref, departed\_at, bags\_count, oversize\_count | → linehaul\_route, vehicle, chauffeur |
| `inventory_sessions`, `inventory_results` | result (CONFORME, MANQUANT, ORPHELIN) | → branch, parcel |
| `courier_profiles` | contract\_type (CONTRACTUEL, SOUS\_TRAITANT, EXTRA), cash\_ceiling\_millimes, max\_parcels | → employee, user, circuit par défaut, vehicle |
| `runsheets` | ref R…, status, validated\_at, claimed\_at, physical\_closed\_at, financial\_closed\_at, total\_parcels, total\_cartons, total\_exchanges, cod\_expected\_millimes | → branch, circuit, driver (`claimed_by`, facultatif jusqu'au scan du QR Code Maître par le livreur, AV-21, DÉC), vehicle |
| `runsheet_lines` | seq, kind (DELIVERY, RETURN\_LOT, PICKUP), outcome, outcome\_at | → runsheet, parcel ou return\_lot ou manifest |
| `runsheet_transfers` | item, at | → runsheets source et cible, user |
| `driver_commands` | client\_id (UUID du téléphone), type, payload, client\_time, status, result | → driver, device ; unique (driver, client\_id) |
| `driver_positions` | lat, lng, speed, recorded\_at | → driver, runsheet ; partitionnée par mois |
| `call_logs` | phone, started\_at | → parcel, driver (preuve d'appel, AV-09) |

#### debrief, returns, offices — caisse et retours (§2.4, §6, §8.7, §8.8, §10.7)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `debrief_sessions` | physical\_at, financial\_at, cash\_expected, cheques\_expected, cash\_received, cheques\_received, gap\_millimes, gap\_ack\_file\_id, receipt\_file\_id | → runsheet (unique), magasinier, caissier, elevation (clôture forcée) |
| `cash_counts` | denomination, quantity | → debrief\_session (billetage) |
| `cheques` | amount\_millimes, bank, last7, photo\_file\_id, status (CHQ\_LIVREUR → CHQ\_REMIS) | → parcel, détenteur actuel |
| `cheque_events` | from\_status, to\_status, at | → cheque, user |
| `cash_days` | business\_date, total\_debrief, previous\_balance, remaining, status (DRAFT, SUBMITTED, VALIDATED, REJECTED), rejection\_comment | → branch ou office ; unique (lieu, date) ; formule OP-01 |
| `cash_day_expenses` | category, amount\_millimes, note, file\_id | → cash\_day |
| `bank_deposits` | slip\_ref, amount\_millimes, file\_id, status | → cash\_day |
| `return_lots` | ref L-RET…, status, code\_hash, code\_attempts, delivered\_at, receipt\_file\_id | → account ou office, origin et destination branch |
| `return_lot_items` | kind (RETURN, EXCHANGE) | → return\_lot, parcel ou exchange\_item |
| `office_stock` | stocked\_at, withdrawal\_code\_hash, attempts, withdrawn\_at | → office, parcel |
| `office_debriefs` | amount\_millimes, at | → office, collecteur |

#### finance — argent (§11)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `ledger_accounts` | owner\_type (MERCHANT, DRIVER, OFFICE, BRANCH, DROPPEX, BANK), kind | Un compte par détenteur et par nature ; un compte BANK par compte bancaire réel, dont un éventuel compte dédié aux fonds des marchands (compte de cantonnement, AV-08) |
| `journal_entries` | type, idempotency\_key (unique), source\_type, source\_id, occurred\_at | **Ajout seulement** |
| `journal_lines` | amount\_millimes (signé) | → entry, ledger\_account ; la somme des lignes d'une écriture vaut 0 (contrôlé par la base) |
| `account_balances` | balance\_millimes, version | → ledger\_account ; recalculée chaque nuit pour contrôle |
| `statements` | ref F…, period, delivered\_count, returned\_count, cod\_gross, fees\_ttc, net, status (VALIDATED, TRANSFER\_PENDING, PAID), excel\_file\_id | → account |
| `statement_lines` | cod, delivery\_fee, size\_supplement, insurance, return\_fee, net | → statement, parcel |
| `invoices` | number, total\_ht, vat, stamp, total\_ttc, pdf\_file\_id | → statement, account ; numéro unique par année |
| `invoice_sequences` | year, last\_number | Verrouillée pendant l'émission : numéros sans trou |
| `payout_requests`, `payouts` | priority, status, bank\_ref, executed\_at | → account, statement |
| `prepaid_movements` | delta (-1 ou +1), reason, idempotency\_key | → account, parcel |
| `credit_notes` | amount\_millimes, reason | → account, parcel, ticket |
| `commission_statements` | period, amount, status | → office |

#### care — SAV (§13)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `tickets` | ref P…, type, priority, status (PRISE\_EN\_CHARGE, RESOLUTION\_EN\_COURS, RESOLU), contact\_phone, description, confidential, take\_due\_at, resolve\_due\_at, taken\_at, resolved\_at, closing\_comment, merchant\_rating (note de satisfaction après clôture, §13.7) | → parcel **ou** manifest (l'un des deux obligatoire), account, agent |
| `ticket_events`, `ticket_attachments` | type, at, file\_id | → ticket |
| `interventions` | type (ADDRESS, PHONE, COD, CANCEL, RESCHEDULE, REDIRECT\_OFFICE), old\_values, new\_values, status, applied\_at, driver\_ack\_at | → parcel, ticket, auteur |
| `loss_investigations` | last\_custodian\_type, custodian\_id, search\_due\_at, outcome | → parcel, ticket |
| `damage_cases` | decision (TOTAL, PARTIAL, REJECTED), amount | → parcel, ticket |

#### fleet — flotte (§12)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `vehicles` | plate (unique), internal\_code, ownership (OWN, SUBCONTRACTOR), category (FOURGONNETTE, CAMION, VOITURE\_COMMERCIALE), brand, model, fuel\_type, target\_consumption, initial\_km, current\_km, status (ACTIF, ENTRETIEN, ACCIDENTEE), fuel\_card\_number, fuel\_card\_limit, qr\_code | → branch ou département, conducteur attitré |
| `vehicle_documents` | type, number, expires\_at, cost, file\_id | → vehicle, supplier |
| `suppliers` | name, type, rne, address, phones, email, website, archived\_at | — |
| `work_orders` | date, km, type, description, parts\_cost, labour\_cost, total\_cost, status (EN\_COURS\_GARAGE, CLOTURE) | → vehicle, fournisseurs pièces et main-d'œuvre |
| `fuel_prices` | fuel\_type, price\_millimes, effective\_from | Historique daté |
| `fuel_entries` | business\_date, km\_yesterday, km\_today, amount\_millimes, liters, channel (APP, MANUAL), validated\_at | → vehicle, photos, valideur ; unique (vehicle, date) ; km\_today > km\_yesterday |
| `vehicle_usage` | business\_date | → vehicle, driver, runsheet (pour trouver le conducteur d'une amende) |
| `fines` | occurred\_at, pv\_number, type, amount\_millimes, imputation (A, B, C), droppex\_share, proof\_file\_id | → vehicle, driver, runsheet |
| `vehicle_incidents` | kind, description, at | → vehicle, driver |

#### hr — ressources humaines (§15)

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `employees` | matricule, identity fields (dont cin\_enc, cin\_hash), address, emergency\_contact, cnss\_enc, tax\_situation, status | → branch, manager |
| `employment_contracts` | type (dont CIVP, Karama, sous-traitant, extra), start, end, salary\_enc | → employee |
| `leave_requests` | type, start\_date, end\_date, status | → employee, valideur |
| `payroll_periods` | month, status (OPEN, CLOSED) | — |
| `payroll_inputs` | kind (colis livrés, colis encaissés, prime forcée, amende, litige, écart de caisse, avance), amount, source\_ref, justification, approved\_by | → period, employee ; chaque retenue reliée à sa source |
| `payslips` | file\_id | → period, employee |
| `discipline_records` | kind, notes | → employee, ticket |

Le Module 7 demande un **calcul automatique de la paie** dans Droppex OS (rémunération selon le contrat, CNSS, IRPP, retenues). S'y ajoutent donc : `payroll_parameters` (barèmes et taux datés), `payslip_lines` (brut, cotisations, impôts, retenues, net, chaque ligne reliée à sa source), `evaluations` et `internal_surveys`. Les règles de calcul détaillées attendent le cahier « Iberis HR x Droppex » (AV-26).

#### notifications, integrations, control-tower, platform

| Table | Colonnes importantes | Relations et contraintes |
| --- | --- | --- |
| `notification_templates` | key, channel, language, body | — |
| `notifications` | channel (SMS, WHATSAPP, EMAIL, PUSH, IN\_APP), status, provider\_ref, attempts, sent\_at, read\_at | → destinataire ; partitionnée par mois (§17.8) |
| `shop_connections` | platform (SHOPIFY, WOOCOMMERCE, PRESTASHOP), shop\_domain, token\_enc, status | → account |
| `webhook_subscriptions`, `webhook_deliveries` | url, secret\_enc, events, status, attempts | → account |
| `kpi_daily_branch`, `kpi_daily_account` | business\_date, compteurs | Tables de synthèse mises à jour par événements |
| `audit_log` | action, target, before, after, ip, at | → user ; **ajout seulement**, partitionnée par mois |
| `outbox` | event\_type, payload, published\_at | Événements à distribuer |
| `processed_events` | consumer, event\_id | Unique (consumer, event\_id) : un événement n'est traité qu'une fois |
| `idempotency_keys` | scope, key, request\_hash, response | Unique (scope, key) |
| `settings` | key, scope\_type, scope\_id, value, effective\_from, changed\_by | Paramètres du §16.2 et interrupteurs de fonctionnalités `features.*` (section 6) |
| `files` | bucket, object\_key, mime, size, sha256, linked\_type, linked\_id | Métadonnées des fichiers S3 |

#### Tables complémentaires (contrôle de conformité, section 21)

| Table | Module | Contenu | Source |
| --- | --- | --- | --- |
| `failure_reasons` | shipments | Motifs officiels : Retourné dépôt (Client injoignable / Téléphone éteint, Reporté par le client, Adresse introuvable, Client absent, Annulé par l'expéditeur, Client n'a pas l'article d'échange), Retour source (Annulé, Produit non conforme, Refus de payer) | §7.4, §13.4, §13.5 (AV-28) |
| `phone_confirmations` | lastmile | Tâche de confirmation téléphonique après TNT2 : colis, agent, résultat, date ; requise avant une 3e sortie | §10.8 |
| `location_share_links` | lastmile | Lien envoyé au destinataire par WhatsApp ou SMS pour partager sa position : jeton, colis, expiration, position reçue | §7.3 |
| `driver_damage_reports` | debrief | « Signaler Avarie Livreur » au débrief physique : colis, photo obligatoire, magasinier | §10.7.1 |
| `fuel_card_statements` | fleet | Relevés mensuels des pétroliers (Agil, Total, Shell, Oilibya) rapprochés des saisies quotidiennes | §12.4 |
| `supplier_invoices`, `supplier_payments` | finance | Factures et règlements des fournisseurs flotte, avec retenue à la source (RAS) | §12.1, §12.3, DS-01 (AV-32, AV-33) |
| `affiliate_applications` | crm | Candidatures d'affiliés reçues depuis le site web | §14.2 |
| Colonnes ajoutées | divers | `accounts.default_goods_type` (type de marchandise par défaut, DS-03) ; `vehicle_incidents.at_fault` (sinistre responsable, §12.7) ; `invoices.withholding_tax_millimes` (RAS des clients B2B mensuels, DS-01) | — |

### Index indispensables

- Index unique sur chaque `ref`.
- `parcels (dest_branch_id, state, updated_at)` pour Active Parcel et le stock du Runsheet Builder ; `parcels (account_id, state, created_at)` pour les listes marchands ; `parcels (state, last_scan_at)` pour les alertes 48 h et 72 h.
- Index trigramme (pg\_trgm) sur `recipient_name` et `phone1` pour la recherche globale.
- Index sur chaque colonne `cin_hash` (recherche par CIN) ; non unique tant que AV-37 n'est pas tranché. Pas de `rib_hash` tant que AV-38 n'en montre pas le besoin.
- `tickets (status, resolve_due_at)` partiel sur les tickets ouverts ; `bags (status)` partiel sur les sacs ouverts.
- Pagination par curseur sur toutes les longues listes, jamais par numéro de page.

## 8. API REST

Une seule API JSON, sous `/api/v1`, décrite automatiquement en OpenAPI à partir des schémas Zod. Les écrans web et l'application mobile utilisent un client généré depuis cette description. Les boutiques en ligne utilisent un sous-ensemble public, sous `/public/v1`. Ce qui suit fixe les conventions, puis liste les points d'accès par module. La liste complète avec les formats détaillés sera générée par le code.

### Conventions

| Sujet | Règle |
| --- | --- |
| Ressources | Noms au pluriel : `/parcels`, `/runsheets`. Les colis, lots, Runsheets et tickets sont adressés par leur référence métier (`/parcels/S4568765437`) |
| Actions métier | `POST` sur une sous-ressource nommée par un verbe : `/runsheets/{ref}/validate`, `/parcels/{ref}/cancel` |
| Listes | Pagination par curseur : `?limit=50&cursor=…` ; filtres en paramètres (`?state=ENCR&branchId=…`) ; tri `?sort=-createdAt` |
| Montants | Entiers en millimes (`codMillimes: 65000`) ; l'affichage en 0,000 DT est fait par les écrans |
| Dates | ISO 8601 en UTC |
| Anti-doublon | En-tête `Idempotency-Key` **obligatoire** sur tous les `POST` de l'application Livreur, des intégrations, des postes de scan et de toute action financière |
| Modifications concurrentes | Le client renvoie la `version` lue ; si l'objet a changé entre-temps : réponse 409 |
| Erreurs | `application/problem+json` avec un `code` stable et des détails par champ ; 400 données invalides, 401 non connecté, 403 non autorisé, 404 introuvable ou hors périmètre, 409 conflit, 422 règle métier refusée, 429 trop de requêtes |
| Fichiers | Le client demande un lien d'envoi temporaire (`POST /files/upload-url`), envoie le fichier au stockage S3, puis cite son identifiant |
| Longs traitements | PDF en lot, import Excel, export : réponse 202 avec un identifiant de tâche ; le résultat arrive par Socket.IO ou par `GET /jobs/{id}` |
| Documentation | Page OpenAPI accessible au personnel technique seulement |

### Catalogue des points d'accès

Le droit exigé est indiqué sous la forme `fonction:niveau` (section 10).

#### Connexion et profil

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | Connexion, renouvellement, déconnexion | Public / connecté |
| `POST /auth/otp/request`, `POST /auth/otp/verify` | Code SMS à 4 chiffres (réactivation Lite, §4.10) | Public, limité |
| `POST /auth/elevate` | Validation superviseur pour une action donnée (§3.3) | Chef Dépôt |
| `POST /auth/pin` | Changement rapide d'opérateur sur un poste partagé par PIN personnel (AV-06, DÉC) ; essais limités | Poste du dépôt déjà ouvert |
| `GET /me` | Profil, offre, droits et périmètres de l'utilisateur | Connecté |
| `GET /search?q=` | Recherche globale (S…, nom, téléphone, §4.3) | Selon périmètre |

#### Colis (`shipments`)

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `GET /parcels` | Liste filtrée (statut, date, gouvernorat…) | `parcels:READ` |
| `POST /parcels` | Création (formulaire Lite, Pro ou Office) → EXCR | `parcels:WRITE` |
| `GET /parcels/{ref}`, `GET /parcels/{ref}/timeline` | Fiche et frise chronologique | `parcels:READ` |
| `PATCH /parcels/{ref}`, `DELETE /parcels/{ref}` | Modifier ou supprimer, en EXCR seulement | `parcels:WRITE` |
| `POST /parcels/smart-paste` | Analyse d'un texte collé (§4.5.1) | `parcels:WRITE` |
| `GET /recipients/{phone}` | Auto-complétion et Trust Score (§3.2, §5.3) | `parcels:WRITE` ; Trust Score réservé Pro |
| `POST /parcel-imports`, `GET /parcel-imports/{id}` | Import Excel et rapport des lignes en erreur (§4.8) | `parcels:WRITE` |
| `POST /labels` | Bordereaux en lot (A4, A4 éco, thermique) → tâche | `labels:WRITE` |

#### Ramassage (`pickup`)

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `POST /pickup-requests` | Valider une demande de Pick-up (sélection ou Scan-to-Manifest) → manifeste L…, colis en END | `pickup:WRITE` |
| `GET /manifests`, `GET /manifests/{ref}`, `GET /manifests/{ref}/pdf` | Manifestes et leur PDF | `pickup:READ` |
| `GET /dispatch/pickups` | Console de Dispatch Pick-up avec compteurs SLA (§10.2.1) | `ops.pickup:READ` |
| `POST /manifests/{ref}/assign`, `POST /manifests/{ref}/anomaly` | Affecter ou réaffecter un livreur ; signaler une anomalie | `ops.pickup:WRITE` |

#### Dépôt (`hub`)

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `POST /hub/dock/scan` | Scan au quai → panneau en moins de 0,2 s, passage RAM → EDEP | `ops.dock:WRITE` |
| `POST /hub/parcels/{ref}/rectify-size` | Rectification F2 ou F3 avec photo | `ops.dock.rectify:WRITE` |
| `POST /hub/locations/{code}/scan` | Scan-to-Location (§3.6) | `ops.dock:WRITE` |
| `POST /hub/bags`, `POST /hub/bags/{ref}/items`, `POST /hub/bags/{ref}/seal` | Ouvrir un sac, y scanner des colis (verrou de destination), sceller | `ops.sorting:WRITE` |
| `POST /hub/tractions` | Départ de navette, Bon de Traction → TRNS | `ops.linehaul:WRITE` |
| `POST /hub/bags/{ref}/receive`, `POST /hub/unbag/scan` | Arrivée et désensachage → RDEP | `ops.linehaul:WRITE` |
| `POST /hub/inventories`, `POST /hub/inventories/{id}/scan`, `POST /hub/inventories/{id}/close` | Inventaire Flash et rapport d'écarts | `ops.inventory:WRITE` |
| `GET /tools/references/{ref}`, `GET /tools/parcel-manifest` | Outils Search et Parcel manifest (§8.9) | `ops.tools:READ` |
| `POST /tools/bulk-update`, `POST /tools/terminate`, `POST /tools/remove-state` | Outils de correction : jamais d'effacement, événement compensatoire avec motif obligatoire (AV-03, DÉC) | `ops.tools:APPROVE` |

#### Livraison (`lastmile`) et application Livreur

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `GET /runsheet-builder/stock`, `GET /runsheet-builder/drivers` | Les deux colonnes du Runsheet Builder (§10.5.1) | `ops.runsheet:READ` |
| `POST /runsheets`, `POST /runsheets/{ref}/validate` | Préparer puis valider (5 conditions). Les colis restent en EDEP ou RDEP, et les lots retours en PRTR, jusqu'au scan du livreur (AV-21, DÉC) | `ops.runsheet:WRITE` (+ élévation pour RG-TMS-DEB) |
| `GET /runsheets/{ref}/pdf` | Runsheet Livreur.pdf | `ops.runsheet:READ` |
| `POST /runsheets/{ref}/transfers` | Transférer colis ou Pick-up vers un autre Runsheet | `ops.monitoring:WRITE` |
| `GET /monitoring/agency/{branchId}` | Tour de Contrôle Agence (§10.6) | `ops.monitoring:READ` |
| `POST /driver/morning-start` | Véhicule, kilométrage et photo, incident (§7.2) | Livreur (soi-même) |
| `POST /driver/runsheets/{ref}/claim` | Scan du QR Code Maître : le livreur prend la tournée en charge ; colis → ENCR, lots retours → RTRN (AV-21, DÉC). `Idempotency-Key` obligatoire ; refusé si un autre livreur l'a déjà pris | Livreur (soi-même) |
| `GET /driver/today` | Tournée du jour à télécharger (Scan-to-Van) | Livreur |
| `POST /driver/sync` | Envoi des actions en attente ; réponse : résultat de chaque action + changements reçus (modifications, annulations, nouveaux Pick-up) | Livreur |
| `POST /driver/positions` | Positions GPS groupées | Livreur |
| `GET /driver/cash`, `GET /driver/fast-pass`, `GET /driver/performance` | Caisse, QR de débrief, performance et amendes (§7.6, §7.7) | Livreur |

#### Débrief, caisse, retours, Office

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `POST /debriefs/{runsheetRef}/physical/scan`, `.../physical/validate` | Bacs A, B, C et équation physique | `ops.debrief.physical:WRITE` |
| `POST /debriefs/{runsheetRef}/physical/force-close` | Clôture forcée → LITIGE LIVREUR | `ops.debrief.physical:APPROVE` + élévation |
| `GET /debriefs/queue`, `POST /debriefs/{runsheetRef}/financial/validate` | File du caissier ; validation → ENCS, caisse à 0 | `ops.debrief.financial:WRITE` |
| `GET /cheques`, `POST /cheques/{id}/move` | Circuit des chèques CHQ\_\* | `finance.cheques:WRITE` |
| `POST /cash-days`, `POST /cash-days/{id}/submit`, `.../validate`, `.../reject`, `POST /bank-deposits` | Caisse journalière des bureaux et versements (§10.7.3) | Agence : WRITE ; siège : APPROVE |
| `GET /returns/preparation`, `POST /return-lots` | Préparation des retours et création de lot L-RET | `ops.returns:WRITE` |
| `GET /return-lots`, `POST /return-lots/{ref}/accept` | Flux Entrant du marchand ; « ACCEPTER LE LOT » → code à 5 lettres | `inbound:WRITE` |
| `POST /office/shipments` | Envoi au guichet (4 blocs, §6.5) | `office.counter:WRITE` |
| `POST /office/dropoffs/scan`, `POST /office/stock/scan`, `POST /office/withdrawals` | Dépôt marchand, entrée en stock relais, retrait par code ou CIN | `office.counter:WRITE` |
| `GET /office/cash`, `POST /office/debrief` | 3 compteurs de caisse ; débrief Office par QR | `office.cash:READ` / `WRITE` |

#### Finance, SAV, flotte, RH, administration

| Méthode et chemin | Usage | Droit |
| --- | --- | --- |
| `GET /bank/summary`, `POST /bank/payout-requests`, `GET /statements`, `GET /statements/{ref}/excel`, `GET /statements/{ref}/invoice` | Menu Bank : solde, demande de virement, états, Etat\_Client.xlsx, facture | `bank:READ` / `bank:APPROVE` |
| `GET /finance/payout-queue`, `POST /finance/statements`, `POST /finance/statements/{ref}/validate`, `POST /finance/payouts` | File des virements, états, virements → PAYE | `finance:WRITE` / `APPROVE` |
| `GET /finance/reconciliation`, `POST /finance/credit-notes` | Rapprochements, avoirs | `finance:APPROVE` |
| `POST /tickets`, `GET /tickets`, `GET /tickets/{ref}`, `POST /tickets/{ref}/take`, `POST /tickets/{ref}/status`, `POST /tickets/{ref}/messages` | Plaintes P… et cockpit agent | `care:WRITE` ; marchand : ses propres tickets |
| `POST /parcels/{ref}/interventions` | Live Rescue et modifications à chaud (adresse, téléphone, COD…) | `care.modify:WRITE` ou `pro.liverescue:WRITE` |
| `POST /parcels/{ref}/cancel` | Annulation selon RG-SAV-ANNL | `care.cancel:WRITE` ; marchand : demande |
| `POST /investigations/{id}/search-order`, `.../close` | Protocole perte (ordre de recherche, PERDU) | `care:APPROVE` |
| `/vehicles`, `/vehicles/{id}/documents`, `/suppliers`, `/work-orders`, `/fuel-prices`, `/fuel-entries` (+ `/validate`), `/fines` (+ `/impute`), `GET /fleet/dashboard` | Gestion de flotte (§12) | `fleet.*` selon §12.1 |
| `/employees`, `/leave-requests`, `/payroll-periods/{id}/inputs`, `/payroll-periods/{id}/close`, `/payslips` | RH et paie (§15) | `hr.*` |
| `POST /employees/{id}/user`, `POST /employees/{id}/user/disable` | Créer ou désactiver le compte de connexion d'un membre du personnel depuis sa fiche RH ; les rôles sont attribués ensuite par `/admin/users/{id}/roles` (voir AV-39) | `hr:WRITE` ; rôles : `access:APPROVE` |
| `/accounts`, `/sub-accounts`, `/pickup-addresses`, `/catalogue-items`, `/tariffs`, `/offices`, `/prospects`, `/contracts`, `/affiliates` | Access Management, CRM, affiliation | `access.*`, `crm.*` |
| `/team/users`, `/team/roles` | Gestion d'équipe Pro et sous-utilisateurs Office | `pro.team:APPROVE`, `office.team:APPROVE` |
| `/geo/*`, `/branches`, `/circuits`, `/settings` | Référentiels et paramètres | Lecture : connecté ; modification : administrateur |
| `GET /kpi/direction`, `GET /kpi/merchant`, `GET /kpi/office` | Tableaux de bord (§9, §4.4, §6.4) | Selon rôle |

#### API publique pour les boutiques en ligne (`/public/v1`)

| Méthode et chemin | Usage |
| --- | --- |
| `POST /public/v1/parcels`, `GET /public/v1/parcels/{ref}` | Créer un colis, lire son statut |
| `POST /public/v1/pickup-requests` | Demander un ramassage |
| `POST /public/v1/webhooks` | S'abonner aux changements de statut (messages signés) |
| `POST /public/v1/connectors/{shopify,woocommerce,prestashop}/events` | Réception des commandes des boutiques connectées (signature vérifiée) |

#### Points d'accès complémentaires (contrôle de conformité, section 21)

| Méthode et chemin | Usage | Droit | Source |
| --- | --- | --- | --- |
| `POST /parcels/{ref}/location-request` | Le livreur demande au destinataire sa position (WhatsApp ou SMS) | Livreur | §7.3 |
| `GET /l/{token}`, `POST /l/{token}` | Page publique, sans compte, où le destinataire partage sa position en 1 clic ; jeton à usage unique qui expire | Public, limité | §7.3 |
| `POST /parcels/{ref}/phone-confirmation` | Confirmation téléphonique après TNT2, exigée avant une 3e sortie | `ops.runsheet:WRITE` ou `care:WRITE` | §10.8 |
| `POST /debriefs/{runsheetRef}/damage-reports` | Avarie signalée au débrief physique (photo obligatoire) | `ops.debrief.physical:WRITE` | §10.7.1 |
| `POST /tickets/{ref}/rating` | Note de satisfaction du marchand après clôture | Marchand (son ticket) | §13.7 |
| `GET /team/productivity` | Productivité des confirmateurs : colis saisis et taux de livraison réel par téléopérateur | `pro.team:APPROVE` | §5.2 |
| `/fuel-card-statements`, `/supplier-invoices`, `/supplier-payments` | Relevés des cartes carburant ; factures et règlements fournisseurs | `fleet.*`, `finance:WRITE` | §12.3, §12.4 |
| `POST /public/v1/affiliate-applications` | Candidature d'affilié depuis le site web | Public, limité | §14.2 |

Authentification par clé d'API du compte, avec limite de débit par clé.

## 9. Temps réel et tâches de fond

Le temps réel sert à trois choses : mettre à jour les tableaux de bord, alerter les équipes (SAV, Chef Dépôt, marchand Pro), et prévenir le livreur d'une modification en moins de 2 secondes (§8.6.1). Tout le reste se fait par de simples requêtes ou par des tâches de fond. Un seul circuit transporte les événements : **table `outbox` → worker → BullMQ → consommateurs**.

### Le circuit des événements

1. L'action métier écrit ses changements **et** une ligne dans `outbox`, dans la même transaction.
2. Le worker critique lit régulièrement les lignes non envoyées (plusieurs workers peuvent le faire sans conflit) et crée une tâche BullMQ pour chaque consommateur abonné.
3. Chaque consommateur fait son travail et enregistre `(consommateur, événement)` dans `processed_events`, dans la même transaction. Un événement reçu deux fois n'est donc traité qu'une fois.
4. En cas d'échec : nouvelles tentatives avec un délai croissant, puis la tâche reste dans la file des échecs. Une alerte part, et un administrateur peut la relancer depuis le back-office.

Format d'un événement : `id`, `type` (forme `module.objet.action`, par exemple `shipments.parcel.state_changed`), `version`, `occurredAt`, objet concerné (type, id, ref, version), périmètre (agence, compte, Office), auteur, identifiant de corrélation, contenu. Si le contenu change de forme, on publie une version 2 à côté de la version 1.

### Salles Socket.IO

Le serveur place lui-même chaque connexion dans ses salles, selon les droits de l'utilisateur. Un client ne peut jamais choisir une salle. Les messages sont courts (identifiant, nouvel état, version) : l'écran recharge ensuite le détail par l'API, qui revérifie les droits. À la reconnexion, les écrans rechargent leurs données et le téléphone se synchronise : un message manqué n'est jamais un problème.

| Salle | Qui y est | Exemples de messages |
| --- | --- | --- |
| `branch:{id}` | Chef Dépôt, dispatch, magasinier, caissier de l'agence | Nouveau Pick-up, colis reçu, livreur inactif, alerte manquant navette, débrief prêt pour la caisse |
| `account:{id}`, `subaccount:{id}` | Marchand et son équipe | Colis livré, tentative échouée (alerte Live Rescue avec son), lot retour en route, taille rectifiée, plainte mise à jour |
| `office:{id}` | Gérant et agents de l'Office | Colis à recevoir, lot retour en route, livreur en approche |
| `driver:{id}` | Le livreur | STOP LIVRAISON, COD ou adresse modifiés, nouveau Pick-up, transfert de colis |
| `care:queue`, `care:confidential` | Agents SAV ; superviseurs | Nouveau ticket, échéance proche, ticket confidentiel |
| `direction` | Direction, Super Admin | Indicateurs mis à jour, alertes globales |
| `user:{id}` | Chaque utilisateur | Notification personnelle, document prêt |

### Le chemin des 2 secondes vers le livreur

1. Le marchand ou l'agent SAV valide la modification ; le serveur l'enregistre en une transaction.
2. Juste après, l'API envoie le message dans la salle `driver:{id}` et déclenche une notification **FCM prioritaire**, au cas où l'application serait fermée. Ce message passe par la file `driver-push`, traitée par le worker critique : un pic de PDF ne peut pas le retarder.
3. Le téléphone affiche le bandeau jaune ou l'alerte « STOP LIVRAISON » et accuse réception.
4. À chaque synchronisation, le serveur renvoie aussi toutes les modifications en attente : c'est le filet de sécurité.
5. Le délai entre la validation et l'accusé de réception est mesuré en permanence. L'objectif ne peut être tenu que si le téléphone a du réseau (AV-15).

### Files de tâches (BullMQ)

| File | Contenu | Priorité | Worker |
| --- | --- | --- | --- |
| `events` | Distribution des événements aux consommateurs | Haute | Critique |
| `driver-push` | Messages FCM prioritaires au livreur | Très haute | Critique |
| `scheduled` | Règles liées au temps (tableau ci-dessous) | Selon la règle | Critique |
| `notifications` | SMS, WhatsApp, e-mail, notifications in-app, avec limite par fournisseur | Normale | Lourd |
| `documents` | PDF (bordereaux, manifestes, Runsheets, factures, contrats, reçus) | Normale ; Runsheets prioritaires entre 07h00 et 08h30 | Lourd |
| `imports-exports` | Import Excel, exports Etat\_Client.xlsx et ERP | Basse | Lourd |
| `webhooks` | Messages vers les boutiques en ligne | Basse | Lourd |

Chaque conteneur worker démarre les files listées dans sa variable `WORKER_QUEUES`. Une tâche `scheduled` qui doit produire un document ou un export ne le fait pas elle-même : elle crée une tâche dans la file du worker lourd.

### Règles liées au temps (heure de Tunisie)

| Règle | Mécanisme |
| --- | --- |
| Cut-off 14h00 (RG-OP-01) | Calculé au moment de la demande |
| Couleur d'attente Pick-up : orange après 2 h, rouge après 4 h | Calculée à l'affichage ; rafraîchissement régulier de la console |
| Délais SLA des 9 types de plainte (§13.2) | Une tâche différée par échéance, annulée si le ticket avance |
| Colis non bippé 2 h après désensachage (§8.5.1) | Tâche différée à la réception du sac |
| Colis bloqué plus de 48 h (§9.1), sans scan depuis 72 h (§13.6.1) | Vérification toutes les heures |
| Livreur inactif depuis 90 min, « vidage de tournée » (§10.6) | À chaque action du livreur, plus vérification toutes les 10 min entre 08h30 et 17h00 |
| Rappel J+12 et mise en veille J+15 (RG-LITE-15J) | Chaque nuit |
| Baisse de volume Pro sur 7 jours (§5.9) | Chaque nuit |
| Pack Prépayé à 10 envois restants | À chaque décompte |
| Documents véhicule à J-15 et J-3, vidange à -500 km, surconsommation de plus de 20 % (§12.2) | Chaque nuit, et à chaque saisie de kilométrage |
| 3 amendes par trimestre (§12.7) | À chaque amende |
| Contrôles comptables, création des partitions du mois suivant | Chaque nuit |
| Purge des positions GPS et archivage des partitions anciennes, selon les durées de conservation | Chaque nuit, une fois AV-12 tranché |

Deux règles complètent ce tableau : après un TNT2, une tâche de confirmation téléphonique est créée pour l'agence ou le SAV, et le Runsheet Builder refuse une 3e sortie tant qu'elle n'est pas faite (§10.8) ; une alerte part quand la caisse d'un Office atteint son plafond d'encaissement, pour déclencher le passage du collecteur (§6.2).

### Ce qui est mis en cache dans Redis

- **En cache, avec une durée de vie** : référentiel géographique, paramètres, tarifs, droits de chaque utilisateur, dernière position de chaque livreur.
- **Jamais en cache** : soldes, état d'un colis utilisé pour une décision, journées de caisse. Toujours lus dans PostgreSQL au moment de l'action.
- **Redis ne contient jamais une information qui n'existe pas aussi dans PostgreSQL.** S'il est perdu, les événements non distribués sont encore dans `outbox` et repartent.

## 10. Authentification, rôles et permissions

Chaque requête est contrôlée par le serveur sur trois questions : **qui** (authentification), **quoi** (la fonction et le niveau autorisés par le rôle) et **sur quelles données** (le périmètre). Les matrices de droits du cahier (§5.2, §10.1, §12.1, §13.1) sont enregistrées comme des données, ce qui permet de les modifier sans toucher au code et de les tester automatiquement.

### Authentification

| Public | Moyen de connexion | Règles |
| --- | --- | --- |
| Personnel du siège et des agences | E-mail ou matricule + mot de passe | Double authentification (code TOTP) obligatoire pour Super Admin, Finance, RH, Access Management, Gestionnaire Parc (DT) |
| Postes partagés du dépôt | Chaque opérateur se connecte ; changement rapide par code PIN personnel de 4 à 6 chiffres (AV-06, DÉC) | Chaque scan est attribué à la personne du PIN ; PIN haché, bloqué après quelques essais (nombre paramétrable) |
| Livreurs | Matricule + mot de passe, puis PIN sur le téléphone enregistré | Session longue liée au téléphone ; coupure à distance ; données locales effacées à la déconnexion |
| Marchands Lite et Pro, sous-utilisateurs Pro | E-mail ou téléphone + mot de passe | Compte Lite réactivé par code SMS à 4 chiffres après mise en veille (§4.10) |
| Gérant et agents d'Office | E-mail ou téléphone + mot de passe | Le gérant crée ses agents (§6.9) |
| Boutiques en ligne | Clé d'API par compte | Montrée une seule fois, révocable, débit limité |

**Jetons.** Après connexion : un jeton d'accès court (10 minutes par défaut) et un jeton de renouvellement qui change à chaque usage. La réutilisation d'un ancien jeton de renouvellement révoque toute la session (signe de vol). Sur le web, le jeton de renouvellement est dans un cookie `HttpOnly`, `Secure`, `SameSite=Strict` ; le jeton d'accès reste en mémoire. Sur le téléphone, dans le coffre sécurisé. Changer un mot de passe ou un rôle coupe les sessions concernées.

**Mots de passe** : hachés avec argon2id ; longueur minimale ; refus des mots de passe trop courants ou présents dans une fuite connue ; blocage progressif après des erreurs. **Pas de changement périodique imposé** (OWASP ASVS 2.1.10, NIST SP 800-63B) : le changement est forcé en cas de compromission suspectée. Une rotation tous les 60 jours a été demandée pour le personnel interne ; elle est en attente de décision (AV-36).

**Validation superviseur (§3.3).** Ce n'est pas un mot de passe partagé. Le Chef Dépôt retape son propre mot de passe sur le poste et obtient une autorisation pour **une seule action sur un seul objet**, valable 2 minutes. L'action, le motif et les deux personnes sont tracés. Concerne : dérogation RG-TMS-DEB, clôture forcée du débrief, forçage d'un livreur indisponible (OP-19, DÉC : élévation obligatoire, motif obligatoire tracé dans `audit_log`, notification à la RH), exception au cut-off pour un client VIP.

### Modèle de droits

- **Fonctions** : une liste unique, par module, tirée des matrices du cahier. Exemples : `ops.pickup`, `ops.dock`, `ops.dock.rectify`, `ops.sorting`, `ops.runsheet`, `ops.monitoring`, `ops.debrief.physical`, `ops.debrief.financial`, `ops.returns`, `finance`, `fleet.vehicles`, `fleet.fuel`, `fleet.fines`, `care`, `care.modify`, `care.cancel`, `hr`, `access`, `pro.bank`, `pro.liverescue`, `pro.team`, `office.counter`, `office.cash`.
- **Niveaux** (§17.6) : `HIDDEN` < `READ` < `WRITE` < `APPROVE`. Une case de matrice qui décrit une action précise (« Scan & Rectification », « Impression seule ») devient une fonction plus fine.
- **Comptes du personnel** : créés depuis la fiche RH du collaborateur (menu RH du back-office), ce qui évite tout compte sans dossier d'employé. Désactiver la fiche coupe le compte et ses sessions.
- **Rôles** : des ensembles de droits. Les rôles du personnel sont livrés prêts à l'emploi et modifiables par l'Access Management, qui les attribue aussi (en attente de confirmation, AV-39). Le gérant Pro et le gérant d'Office créent les rôles de leur équipe, **sans jamais dépasser leurs propres droits ni leur offre**.
- **Périmètres** : `GLOBAL`, `BRANCH` (une ou plusieurs agences), `ACCOUNT`, `SUB_ACCOUNT` ou `WAREHOUSE` (§5.2 ligne 9), `OFFICE`, `SELF` (le livreur ne voit que sa tournée, sa caisse, ses amendes).
- **Offre** : en plus des droits, le serveur vérifie que l'offre du compte inclut la fonction (Lite ou Pro). Les fonctions Pro restent visibles chez Lite avec le badge 🔒 PRO (§4.1), mais le serveur refuse leur usage.

### Contrôle en trois points

1. **À l'entrée de la route** : décorateur `@Permission('ops.runsheet', 'WRITE')`. Sans le droit : 403.
2. **Dans la lecture en base** : le filtre de périmètre est ajouté automatiquement à chaque requête. Un objet hors périmètre répond 404, comme s'il n'existait pas.
3. **Dans la réponse** : les champs non autorisés sont retirés. Exemple : un Confirmateur ne reçoit jamais « CA & Cash » (§5.2 ligne 2).

### Rôles livrés au démarrage

| Rôle | Application | Périmètre par défaut | Droits (source) |
| --- | --- | --- | --- |
| Super Admin / Direction | Admin Hub | Global | Tout (§18.3) |
| Chef Dépôt | Back-office, postes | Son agence | §10.1, §12.1, §13.1 |
| Magasinier / Agent de quai | Postes du dépôt | Son agence | §10.1 |
| Agent Dispatch | Back-office | Son agence | §10.1 |
| Caissier d'agence | Back-office | Son agence | §10.1, §10.7.3 |
| Caissier général (siège) | Back-office | Global | §10.7.3 (validation des caisses) |
| Finance / Comptabilité siège | Back-office | Global | §11, §12.1 |
| Gestionnaire Parc | Back-office | Global | §12.1 |
| Superviseur SAV, Agent SAV | Back-office | Global | §13.1 |
| Commercial, Directeur Commercial | Back-office | Son portefeuille | §14 |
| RH / DRH | Back-office | Global | §15, §12.1 |
| Chauffeur Linehaul | Postes, mobile | Ses navettes | §18.3 |
| Livreur (Contractuel, Sous-Traitant, Extra) | Application Livreur | Soi-même | §7 |
| Marchand Lite | Portail | Son compte | §4 (accès unique) |
| Gérant, Confirmateur, Magasinier, Agent SAV, Comptable (Pro) | Portail | Son compte, sous-comptes ou entrepôts affectés | §5.2 |
| Gérant d'Office, Agent de guichet | Portail | Son Office | §6.3 |

### Exemple : matrice Opérations Hub et Agences (§10.1)

| Fonction | Chef Dépôt | Magasinier | Agent Dispatch | Caissier |
| --- | --- | --- | --- | --- |
| `ops.pickup` (2.1) | APPROVE (édition et forçage) | READ | WRITE (création, affectation) | HIDDEN |
| `ops.dock` (2.2) | APPROVE | WRITE (scan et rectification) | READ | HIDDEN |
| `ops.sorting` (2.3) | APPROVE | WRITE (scan et scellage) | READ | HIDDEN |
| `ops.runsheet` (2.4) | APPROVE | `ops.runsheet.print` seulement | WRITE | READ |
| `ops.monitoring` (2.5) | APPROVE | HIDDEN | WRITE (réaffectation) | READ |
| `ops.debrief.physical` (2.6) | APPROVE (validation des écarts) | WRITE | READ | READ |
| `ops.debrief.financial` (2.7) | APPROVE (validation des écarts) | HIDDEN | HIDDEN | WRITE (encaissement et clôture) |
| `ops.returns` (2.8) | APPROVE | WRITE (lots retours) | READ | HIDDEN |

Les autres matrices (Pro §5.2, Flotte §12.1, SAV §13.1) sont transcrites de la même façon dans `packages/contracts/permissions`. Un test généré appelle chaque route avec chaque rôle et vérifie le résultat attendu.

### Règles particulières de visibilité

- Plaintes « Comportement employé » : visibles seulement par le Superviseur SAV et le Chef Dépôt du livreur (§13.7).
- Export de la base clients : peut être interdit aux sous-utilisateurs Pro (§5.2).
- Chef Dépôt : seulement les véhicules et les carburants de son agence (§12.1, §12.6).
- ALERTE MANQUANT LINEHAUL : jamais affichée côté Dropship (§10.4).

## 11. Sécurité

La sécurité repose sur des règles simples appliquées partout : tout est chiffré en transit, les données les plus sensibles le sont aussi en base, les codes courts sont protégés par un nombre d'essais limité, et les journaux d'audit ne peuvent pas être modifiés. L'objectif de référence est le niveau 2 de l'OWASP ASVS pour les parties exposées à Internet.

### Règles de sécurité

| Domaine | Règle |
| --- | --- |
| Transport | HTTPS partout (TLS géré par Nginx) ; connexions chiffrées entre l'application, PostgreSQL et Redis |
| Entrées | Toute donnée reçue est validée par Zod ; champ inconnu refusé ; taille des requêtes limitée |
| Limites de débit | Globales par adresse IP ; plus strictes sur connexion, codes SMS, codes à 5 lettres et 4 chiffres, API publique (par clé). Compteurs dans Redis |
| Codes courts (§3.3) | 4 chiffres = 10 000 valeurs, 5 lettres ≈ 12 millions : stockés hachés, liés à un seul objet, expirent, bloqués après quelques essais (nombre paramétrable), chaque échec tracé |
| En-têtes | En-têtes de sécurité standard (helmet) ; liste des domaines autorisés (CORS) par site |
| Erreurs | Jamais de détail technique ni de trace dans les réponses |
| Fichiers | Envoi direct vers S3 par lien temporaire limité en type et en taille ; vérification du vrai type ; images réencodées (métadonnées supprimées) ; téléchargement par lien temporaire après contrôle des droits ; stockage privé |
| Imports Excel | Lus par le worker lourd, avec limites de lignes et de taille |
| Webhooks | Messages sortants signés (HMAC + horodatage) ; messages entrants Shopify et WooCommerce vérifiés avant traitement |
| Données très sensibles | RIB, CIN, salaires, n° CNSS chiffrés par l'application (AES-256-GCM, clé dans le coffre de secrets). Les colonnes `*_hash` utilisent une clé HMAC distincte, elle aussi dans le coffre : le CIN n'a que 10⁸ valeurs, un hachage sans clé se retrouverait en quelques secondes |
| Masquage | Téléphones partiellement masqués quand le rôle n'a pas besoin du numéro complet ; aucune donnée personnelle dans les journaux techniques |
| Audit | `audit_log` : chaque modification dans le back-office et chaque action des sous-utilisateurs Pro (§5.2), avec avant et après. L'application n'a que le droit d'**ajouter** dans `audit_log`, `parcel_events` et `journal_lines` : la base interdit toute modification |
| Secrets | Jamais dans le code ; un fichier `.env` par serveur, lisible par le seul compte de service, ou le coffre de secrets de l'hébergeur ; rotation possible sans redéploiement du code |
| Comptes PostgreSQL | Un compte par usage : application, migrations, lecture des rapports, sauvegardes. Chacun a sa limite de connexions (`CONNECTION LIMIT`, section 15) et ses délais maximum (section 7) |
| Dépendances | Analyse automatique des bibliothèques et des images Docker à chaque construction |
| Téléphones des livreurs | Base locale chiffrée (SQLCipher), clé dans le coffre du téléphone ; session révocable ; téléphones enregistrés |
| Sauvegardes | Chiffrées, stockées dans un autre lieu, avec des identifiants séparés |

### Protection des données personnelles

La plateforme traite beaucoup de données personnelles : téléphones et adresses des destinataires, CIN, comportement de livraison, données RH. Deux points sont à confirmer avant la mise en production : les obligations au titre de la protection des données personnelles en Tunisie (INPDP) et l'éventuelle obligation d'héberger les données en Tunisie (AV-13) ; et la base légale du Trust Score et du géocodage, qui réutilisent l'historique d'un destinataire entre marchands (AV-11).

## 12. Transactions, cohérence et argent

Trois mécanismes garantissent qu'aucun colis ni aucun dinar ne se perd : **une action métier = une transaction PostgreSQL**, **un verrou sur chaque objet modifié** pour que deux personnes ne le changent pas en même temps, et **un identifiant anti-doublon** sur chaque demande qui peut être envoyée deux fois. L'argent est tenu dans un grand livre à partie double qu'on ne modifie jamais.

### Cycle de vie du colis (§2.1–§2.2)

```mermaid
stateDiagram-v2
  state "Expédition créée (EXCR)" as EXCR
  state "Enlèvement demandé (END)" as END
  state "Ramassé (RAM)" as RAM
  state "Entrée dépôt (EDEP)" as EDEP
  state "En transit inter-dépôt (TRNS)" as TRNS
  state "Reçu dépôt destination (RDEP)" as RDEP
  state "En cours de livraison (ENCR)" as ENCR
  state "Tentative échouée (TNT1 / TNT2)" as TNT
  state "Livré (LIVR)" as LIVR
  state "Encaissé dépôt (ENCS)" as ENCS
  state "Payé et facturé (PAYE)" as PAYE
  state "Préparation retour expéditeur (PRTR)" as PRTR
  state "Retour en transit (RTRN)" as RTRN
  state "Reçu expéditeur (REX)" as REX
  state "Annulé (ANNL)" as ANNL
  state "Litige livreur, retenue sur paie (LITIGE LIVREUR)" as LITIGE

  [*] --> EXCR: créé
  EXCR --> END: manifeste L validé
  END --> EXCR: RG-OP-02 cas A
  END --> RAM: scan du livreur
  EXCR --> RAM: RG-OP-02 cas B
  RAM --> EDEP: scan au quai
  EDEP --> TRNS: sac scellé, navette partie
  TRNS --> RDEP: désensaché
  EDEP --> ENCR: QR Maître scanné par le livreur
  RDEP --> ENCR: QR Maître scanné par le livreur
  ENCR --> LIVR: livré
  ENCR --> TNT: retourné dépôt
  TNT --> ENCR: remis en tournée
  TNT --> PRTR: 3e échec
  ENCR --> PRTR: retour source
  LIVR --> ENCS: débrief financier
  ENCS --> PAYE: virement
  PRTR --> RTRN: lot sur Runsheet, QR Maître scanné
  RTRN --> REX: code 5 lettres
  EXCR --> ANNL: annulé
  END --> ANNL: annulé
  RAM --> PRTR: annulé dans le réseau
  ENCR --> LITIGE: clôture forcée
  PAYE --> [*]
  REX --> [*]
  ANNL --> [*]
```

Non dessinés pour la lisibilité : annulation depuis EDEP, TRNS et RDEP (comme depuis RAM) ; PERDU, possible depuis tout état après enquête (§13.6.1) ; le passage par un point relais (AV-04) ; le cycle de l'échange E… (AV-05).

**Décisions intégrées en v1.1 :**

- **Prise en charge par le livreur (AV-21, DÉC).** Aucun colis ne passe en ENCR, et aucun ne sort du dépôt, avant que le livreur ait scanné le QR Code Maître de son Runsheet. La validation du Runsheet par le dispatch prépare la tournée ; c'est le scan qui transfère au livreur la responsabilité des colis et de l'argent.
- **RET\_DEP et Livré Chq (AV-17, DÉC).** RET\_DEP n'est pas un état : c'est l'action du livreur « Retourné dépôt », qui mène à TNT1 ou TNT2. « Livré Chq » est l'état LIVR avec `payment_method = CHEQUE` ; « Livré » en espèces est LIVR avec `payment_method = CASH` (DS-01 : LIV\_ESP, LIV\_CHQ).
- **Corrections (AV-03, DÉC).** Les outils « Remove state », « Bulk update » et « Terminate » n'effacent ni n'écrasent jamais rien. Ils passent par la machine à états et ajoutent un événement compensatoire (`event_type = CORRECTION`) avec un motif obligatoire, sous le droit `ops.tools:APPROVE`.

**Règle de mise en œuvre** : la table des transitions du §2.2 est codée une seule fois, dans `shipments/domain/parcel-state-machine.ts`. Chaque transition indique son point de départ, son point d'arrivée, qui peut la déclencher, et ses contrôles (motif obligatoire, verrou multi-cartons, colis annulé, code à 5 lettres…). Aucun autre code ne modifie la colonne `state`.

### Une transition, étape par étape

1. Ouvrir une transaction.
2. Lire le colis **en le verrouillant** (`SELECT … FOR UPDATE`) : une autre transition sur le même colis attend son tour.
3. Vérifier que la transition est autorisée depuis l'état actuel, avec ses contrôles.
4. Mettre à jour le colis (état, date, version + 1).
5. Ajouter la ligne dans `parcel_events` (qui, où, quand, GPS, motif).
6. Passer les écritures comptables si la transition touche l'argent (LIVR, ENCS, PAYE).
7. Ajouter l'événement dans `outbox`.
8. Valider la transaction. Si une étape échoue, **rien n'est enregistré**.

### Exemple : le débrief financier en une transaction (§10.7.2)

| Étape | Module | Effet |
| --- | --- | --- |
| 1 | `debrief` | Vérifie que le débrief physique est équilibré ; compare montant remis et montant attendu |
| 2 | `shipments` | Tous les colis LIVR du Runsheet passent en ENCS |
| 3 | `finance` | Écritures : espèces et chèques passent de la caisse du livreur au coffre de l'agence ; COD des marchands rendu disponible |
| 4 | `finance` | En cas d'écart : dette du livreur ; les marchands restent crédités à 100 % (RG-FIN) |
| 5 | `debrief` | Session clôturée, ticket de quittance, chèques en CHQ\_AGENCE, montant ajouté au DailyCash |
| 6 | `lastmile` | Runsheet marqué « clôturé financièrement » (levée de RG-TMS-DEB pour demain) |
| 7 | plateforme | Événements : dette livreur (vers RH), notifications |

Si l'étape 3 échoue, les colis restent en LIVR et la caisse du livreur n'est pas remise à zéro.

### Le grand livre

Chaque mouvement d'argent est une **écriture équilibrée** : ce qui sort d'un compte entre dans un autre, la somme des lignes vaut zéro (contrôlé par la base). On ne modifie ni ne supprime jamais une écriture ; une erreur se corrige par une écriture inverse. Chaque écriture porte une clé unique : si elle est envoyée deux fois, elle n'est enregistrée qu'une fois.

| Événement | Entre dans | Sort de |
| --- | --- | --- |
| Livraison en espèces (LIVR) | Caisse du livreur | COD en cours du marchand |
| Livraison par chèque | Chèques détenus par le livreur | COD en cours du marchand |
| Débrief équilibré (ENCS) | Coffre de l'agence | Caisse ou chèques du livreur |
| Écart de caisse de X DT | Dette du livreur | Caisse du livreur |
| ENCS : COD disponible | COD disponible du marchand | COD en cours du marchand |
| Frais Droppex (facturation directe, F-16) | Chiffre d'affaires et TVA | COD disponible du marchand |
| Virement au marchand (PAYE) | Banque (sortie) | COD disponible du marchand |
| Versement du DailyCash | Fonds en route vers la banque | Coffre de l'agence |
| Frais payés au guichet Office | Caisse de l'Office (dette envers Droppex) | Chiffre d'affaires et TVA |
| Commission de l'Office | Commission due à l'Office | Charge de commission |
| Avoir après perte (§13.6.1) | COD disponible du marchand | Charge d'indemnisation |

Les soldes affichés (« Solde Net Disponible Validé » du marchand, caisse du livreur, compteurs de l'Office) sont lus dans `account_balances`, mise à jour dans la même transaction. Chaque nuit, ils sont recalculés à partir des lignes ; tout écart déclenche une alerte. Le plan comptable exact et les taux de TVA sont à valider par le comptable (AV-08).

**Fonds des marchands et trésorerie de Droppex.** Le grand livre les sépare déjà : le COD appartient aux comptes « COD en cours » et « COD disponible » de chaque marchand, distincts du chiffre d'affaires de Droppex. Chaque compte bancaire réel a son propre compte `BANK`. Si Droppex tient un compte bancaire dédié aux fonds des marchands (compte de cantonnement), il devient un compte `BANK` de plus, et le comptable fixe quelles écritures le mouvementent (virements PAYE, versements du DailyCash…). Cela ne demande aucun changement de schéma ; la question est posée au comptable dans AV-08.

Le Pack Prépayé suit la même logique, en nombre d'envois : -1 à chaque END, +1 en cas d'annulation avant ramassage (§11.1), sans jamais effacer de mouvement.

### Anti-doublon

- **Requêtes** : l'en-tête `Idempotency-Key` est enregistré avec la réponse ; la même clé renvoie la même réponse. La même clé avec un contenu différent est refusée.
- **Actions du livreur** : chaque action porte un identifiant créé par le téléphone ; la base refuse un deuxième enregistrement du même identifiant.
- **Douchettes** : un double bip sur le même colis dans la même seconde est ignoré par le poste et par le serveur.

### Actions hors réseau et conflits

Le serveur rejoue chaque action du livreur dans l'ordre où elle a été faite et la vérifie avec l'état actuel. Trois réponses possibles : **acceptée**, **refusée** (avec la raison) ou **en conflit**. Le cas typique de conflit : le colis a été annulé pendant que le livreur était hors réseau, et il l'a livré. Proposition (à valider, AV-15) : la livraison est enregistrée car elle a eu lieu, le colis est signalé au Chef Dépôt et au SAV, qui décident de la suite.

### Contrôles quotidiens

- Grand livre : soldes = somme des lignes.
- Chaque livreur à 0,000 DT après son débrief.
- Aucun colis ENCS sans écriture correspondante.
- Chèques : état CHQ\_\* cohérent avec le compte qui les détient.
- DailyCash = somme des débriefs de la journée, puis = versement bancaire.

## 13. Frontend web

Deux applications React séparées : le **portail** pour les clients externes (Dropship Lite, Pro Sender, Droppex Office) et le **back-office** pour le personnel (Admin Hub et postes du dépôt). Elles partagent les composants visuels, les traductions et le client API généré. Chaque information a un seul responsable : **TanStack Query pour les données du serveur, Zustand pour les réglages locaux, React Hook Form pour les formulaires, l'adresse de la page pour les filtres.**

### Pourquoi deux applications

| Application | Publics | Raison |
| --- | --- | --- |
| `apps/portal` | Marchands Lite et Pro et leurs équipes ; gérants et agents d'Office | Lite et Pro partagent le même code, avec les fonctions Pro visibles et verrouillées chez Lite (§4.1). L'Office a « la même ergonomie que Dropship » (§17.1). Responsive et installable sur téléphone (§4.1, AV-07) |
| `apps/backoffice` | Personnel du siège et des agences | Le code réservé au personnel n'est jamais envoyé aux clients. Domaine et cookie de session séparés. Postes du dépôt en mode plein écran |

### Rôle de chaque bibliothèque

| Bibliothèque | Responsable de | Interdit |
| --- | --- | --- |
| TanStack Query + client généré (Orval) | Toutes les données du serveur, leur cache, leur rafraîchissement | Appels écrits à la main |
| Zustand | Session, agence ou sous-compte actif, mode sombre (§4.3), volume des sons, saisie en cours au poste de scan | Copier des données du serveur |
| React Hook Form + Zod | Formulaires, avec les mêmes règles que le serveur (téléphone à 8 chiffres, 24 gouvernorats, frais F-01…) | — |
| TanStack Table | Grands tableaux ; tri, filtres et pagination faits par le serveur | Filtrer des milliers de lignes dans le navigateur |
| React Router | Pages, chargement par fonctionnalité, protection par droits | — |
| Socket.IO client | Reçoit les changements et rafraîchit les bonnes données ; déclenche les sons | Servir de source de données |
| shadcn/ui, Tailwind | Composants et style, mode clair et sombre | — |
| Recharts | Graphiques des tableaux de bord | — |
| MapLibre GL | Carte Live, positions, points relais | — |
| i18next | Textes en français ; montants 0,000 DT ; heures de Tunisie ; prêt pour l'arabe (AV-02) | Texte écrit en dur dans un composant |

### Arborescence

```text
apps/portal/
├─ src/
│  ├─ main.tsx
│  ├─ app/
│  │  ├─ providers.tsx            QueryClient, i18n, thème, Socket.IO
│  │  ├─ router.tsx               routes chargées par fonctionnalité, gardées par droits et offre
│  │  └─ layouts/                 barre latérale, recherche globale, cloche de notifications, bouton « Passage au Pro »
│  ├─ features/
│  │  ├─ dashboard/               cartes compteurs, anneau, courbe hebdomadaire, flux de notifications (§4.4)
│  │  ├─ parcel-create/           formulaire 2 colonnes, Smart Paste, assurance (§4.5, §5.3)
│  │  ├─ parcels/                 colis créés, colis actifs, frise, suivi échange (§4.6)
│  │  ├─ pickup-request/          sélection, Scan-to-Manifest, manifeste PDF
│  │  ├─ inbound-returns/         Flux Entrant, ACCEPTER LE LOT, code à 5 lettres (§4.7, §5.6)
│  │  ├─ imports/                 import Excel avec lignes en rouge (§4.8)
│  │  ├─ bank/                    solde, demande de virement, états, chèques, pipeline Pro (§4.9.2, §5.7)
│  │  ├─ complaints/              assistant 4 étapes et suivi (§4.9.1)
│  │  ├─ live-rescue/             Pro : alertes et interventions (§5.5)
│  │  ├─ team/                    Pro et Office : utilisateurs, rôles, journal d'audit, productivité des confirmateurs (§5.2)
│  │  ├─ shops/                   Pro : sous-comptes, entrepôts, catalogue, connecteurs (§5.9)
│  │  ├─ office-counter/          Office : envoi 4 blocs, dépôt marchands, stock relais, retraits (§6)
│  │  ├─ office-cash/             Office : 3 compteurs, commissions
│  │  ├─ downloads/               centre de téléchargement, archive, guide
│  │  └─ settings/                profil, RIB, passage en Pro
│  └─ shared/                    useCan, useOffer, useRealtime, formateurs
├─ index.html
└─ vite.config.ts

apps/backoffice/src/features/
├─ control-tower/               M1 : indicateurs, graphiques, matrice inter-agences (§9)
├─ pickup-dispatch/             M2.1 : console de dispatch Pick-up
├─ station-dock/                M2.2 : poste quai, clavier et douchette, F2/F3, sons
├─ station-sorting/             M2.3 : tri assisté, sacs, scellés, navettes, désensachage
├─ runsheet-builder/            M2.4 : deux colonnes, jauges, génération PDF
├─ agency-monitor/              M2.5 : suivi en direct, transferts
├─ station-debrief-physical/    M2.6 : bacs A, B, C
├─ station-debrief-financial/   M2.7 : billetage, chèques, écarts
├─ returns-preparation/         M2.8 : lots retours
├─ cash-days/                   caisses journalières, validation siège
├─ finance/                     M3 : file des virements, états, factures, chèques, rapprochements
├─ fleet/                       M4 : tableau de bord, véhicules, fournisseurs, entretiens, carburant, amendes
├─ care/                        M5 : cockpit 3 panneaux, modifications, annulations, pertes
├─ access-crm/                  M6 : comptes, Offices, contrats, affiliés
├─ hr/                          M7 : dossiers, collaborateurs et leur compte de connexion, congés, paie
├─ tms-tools/                   Search, Bulk update, Terminate, Remove state, Parcel manifest
└─ admin/                       rôles et matrice des droits, paramètres, interrupteurs de fonctionnalités,
                                référentiel géographique, file des échecs
```

Chaque dossier de `features/` contient ses composants, ses hooks, ses routes, ses traductions et ses tests. Un dossier n'importe jamais l'intérieur d'un autre ; ce qui est commun monte dans `shared/` ou dans `packages/ui`.

### Postes du dépôt (quai, tri, débrief)

- **100 % clavier et douchette** (§10.3) : champ de scan toujours actif ; la douchette est lue comme un clavier rapide terminé par Entrée ; raccourcis F2 et F3 ; aucune action à la souris.
- **Changement d'opérateur par PIN** (AV-06, DÉC) : le poste reste ouvert ; l'opérateur suivant tape son PIN et chaque scan lui est attribué.
- **Panneau en moins de 0,2 s** : une seule requête `POST /hub/dock/scan`, qui renvoie un panneau prêt à afficher.
- **Sons** préchargés : bip court, double bip, sirène qui bloque l'écran (§10.3.2) ; messages de tri dictés (§8.4.2).
- **Webcam** pour la photo de rectification ; **impression** des mini-tickets et étiquettes par le navigateur en mode kiosque ou par un petit logiciel d'impression local, selon les imprimantes (AV-16).

### Comportements communs

- Erreurs : message clair en français à partir du code d'erreur du serveur ; Sentry reçoit le détail.
- Chargement : squelettes gris ; listes vides avec l'action suivante proposée.
- Boutons désactivés pendant l'envoi ; identifiant anti-doublon sur chaque action importante.
- Les droits et l'offre cachent ce qui n'est pas permis, mais le serveur reste seul juge (section 10).
- Une fonction coupée par un interrupteur (section 6) disparaît du menu ; si le serveur répond `FEATURE_DISABLED`, un message clair l'explique.

## 14. Application mobile Livreur

L'application Livreur est faite avec React Native et Expo, pour Android en priorité. **Principe : chaque geste du livreur est d'abord enregistré sur le téléphone, dans une base chiffrée, puis envoyé au serveur dès que le réseau le permet** (§7.8). Le serveur revérifie chaque action. Les modifications urgentes arrivent par Socket.IO quand l'application est ouverte, par FCM sinon, et sont vérifiées à chaque synchronisation.

### Fonctionnement hors réseau

1. **Le matin (Morning Start et Scan-to-Van, §7.2)** : le livreur scanne le QR Code de son véhicule si besoin, saisit le kilométrage avec la photo du compteur, puis scanne le QR Code Maître de son Runsheet. Ce scan (`POST /driver/runsheets/{ref}/claim`) le rend responsable de la tournée : les colis passent en ENCR et les lots retours en RTRN (AV-21, DÉC). C'est le seul geste de la tournée qui exige le réseau ; il se fait au dépôt. L'application télécharge alors toute la tournée : colis, ramassages, lots retours, montants.
2. **Chaque geste devient une action** enregistrée dans la file locale : livré espèces, livré chèque, retourné dépôt, retour source, remise de lot (code à 5 lettres), scan de ramassage, Pick-up impossible, plein de carburant, incident véhicule. Chaque action porte un identifiant unique, l'heure du téléphone, la position GPS et les photos liées.
3. **L'écran se met à jour immédiatement**, même sans réseau (caisse, compteurs, liste).
4. **Synchronisation** dès que le réseau revient, et toutes les 30 secondes quand il est là : envoi des actions en attente (`POST /driver/sync`), réception du résultat de chacune et des changements venus du serveur (modifications, annulations, nouveaux Pick-up, transferts).
5. **Conflits** : affichés au livreur et transmis au Chef Dépôt (section 12).

### Contrôles du cahier appliqués sur le téléphone (et revérifiés par le serveur)

- Kilométrage du matin supérieur au dernier connu (§7.2, RG-CARB-01).
- Alerte sonore si tous les cartons d'un colis multi-cartons ne sont pas scannés au chargement (§3.4).
- Échange : livraison impossible sans scan de l'étiquette E… et photo (§7.4, OP-13).
- « Retourné dépôt » grisé tant que le client n'a pas été appelé depuis l'application ou deux tentatives enregistrées ; motif obligatoire (§7.4, AV-09).
- Alerte géographique si le livreur est à plus de 1 km de la délégation (§7.4, AV-10).
- Code à 5 lettres obligatoire pour REX.
- STOP LIVRAISON : boutons de livraison désactivés ; seul « Retourné dépôt » avec le motif « Annulé par l'expéditeur » reste actif (§13.4).
- Modification SAV ou marchand : bandeau jaune, ancien COD barré, nouveau COD utilisé pour la caisse (§7.4).

### Écrans (§7)

| Écran | Contenu |
| --- | --- |
| Morning Start | Véhicule, kilométrage et photo, signalement express, Scan-to-Van |
| Carte et liste | Pins bleus (livraisons), orange (Pick-up), violets (remise de lot), numérotés dans l'ordre ; Pick-up ajoutés en cours de tournée avec vibration ; demande de localisation au client par WhatsApp ou SMS |
| Fiche colis (Smart Action Screen) | Téléphones, nom, adresse, service, remarque, COD en grand ; les 5 boutons d'action |
| Pick-up | Scan du manifeste (mode express) ou colis par colis (mode continu) ; preuve de Pick-up impossible |
| Caisse | Espèces, chèques, décompte des statuts, plafond (selon OP-05), plein de carburant |
| Fast-Pass Débrief | QR Code unique : colis à rendre, espèces, chèques ; reçu numérique après validation |
| Performance | Colis livrés, prime du mois, taux de livraison, amendes et retenues avec photo du PV |

### Arborescence

```text
apps/driver/
├─ app/                          écrans (Expo Router)
│  ├─ (auth)/login.tsx  pin.tsx
│  ├─ morning-start.tsx
│  ├─ tour/index.tsx             liste
│  ├─ tour/map.tsx               carte
│  ├─ parcel/[ref].tsx           Smart Action Screen
│  ├─ pickup/[ref].tsx
│  ├─ return-lot/[ref].tsx
│  ├─ cash.tsx  fuel.tsx  fast-pass.tsx  performance.tsx
│  └─ _layout.tsx
├─ src/
│  ├─ offline/
│  │  ├─ db.ts                   base SQLite chiffrée (SQLCipher), clé dans le coffre du téléphone
│  │  ├─ snapshot.ts             tournée téléchargée
│  │  ├─ commands.ts             file d'actions (ajout seulement)
│  │  └─ sync.ts                 envoi, résultats, changements, nouvelles tentatives
│  ├─ scanner/                   vision-camera, lampe, bip, vibration
│  ├─ location/                  GPS en arrière-plan (20 s, pause après 5 min d'arrêt)
│  ├─ realtime/                  Socket.IO et notifications FCM (STOP, COD, Pick-up)
│  ├─ media/                     photos : compression, stockage chiffré, envoi S3
│  ├─ calls/                     appel depuis l'application et journal d'appels
│  └─ state/                     Zustand : session, statut de synchronisation
├─ app.config.ts                 permissions (caméra, localisation, notifications), FCM
└─ eas.json                      constructions et canaux de mise à jour
```

### Règles techniques

- **Aucune décision métier ne repose sur l'heure du téléphone seule** : le serveur garde l'heure de réception et l'heure déclarée.
- **Photos** compressées (environ 200 Ko), gardées chiffrées jusqu'à l'envoi, envoyées directement à S3 ; l'action cite la photo, l'ordre d'envoi n'a donc pas d'importance.
- **GPS** : toutes les 20 s en mouvement, pause après 5 min à l'arrêt ou à la clôture de tournée (§7.8) ; positions envoyées par lots. Un service visible en permanence pendant la tournée évite qu'Android coupe le suivi.
- **Sécurité** : téléphone enregistré, session révocable à distance, base locale effacée à la déconnexion.
- **Mises à jour** : corrections diffusées par Expo sans passer par le magasin d'applications ; changements natifs par une nouvelle version.
- **Plateforme** : Android en priorité ; iOS seulement si des livreurs en ont besoin (AV-01).

## 15. Exigences de performance

Trois objectifs viennent directement du cahier (0,2 s au quai, 0,2 s pour le scanner mobile, 2 s pour le Live Rescue). Les autres sont des objectifs techniques (DT) fixés pour que l'outil reste fluide à 10 000 colis par jour. Tous sont mesurés en continu en production, au 95e centile (95 % des cas doivent faire mieux).

### Objectifs

| Opération | Objectif | Origine |
| --- | --- | --- |
| Affichage du panneau au quai après un bip | < 0,2 s | §10.3, §17.4 (EF) |
| Décodage d'un code-barres par la caméra du téléphone | < 0,2 s | §7.8 (EF) |
| Modification ou annulation visible sur le téléphone du livreur (téléphone connecté) | < 2 s | §8.6.1 (EF) |
| Lecture d'une fiche ou d'une petite liste | < 300 ms | DT |
| Liste filtrée de colis (50 lignes) | < 500 ms | DT |
| Recherche globale (S…, nom, téléphone) | < 500 ms | DT |
| Synchronisation d'un lot d'actions du livreur | < 1 s | DT |
| Validation d'un Runsheet (5 conditions) | < 1 s, PDF disponible en < 10 s | DT |
| Validation d'un débrief financier | < 1 s | DT |
| Mise à jour d'un tableau de bord après un événement | < 5 s | DT |
| Bordereaux en lot (100 colis) | < 30 s | DT |
| Import Excel (1 000 lignes) avec rapport d'erreurs | < 60 s | DT |
| Disponibilité pendant les heures d'activité (06h00–22h00) | 99,5 % par mois | AV-24, DÉC |

### Comment ces objectifs sont tenus

| Sujet | Moyen |
| --- | --- |
| Scan au quai | Une seule requête indexée par référence ; panneau préparé côté serveur ; aucun appel externe ; aucune génération de document dans la requête |
| Listes | Index adaptés aux écrans (section 7) ; pagination par curseur ; filtres traités par PostgreSQL ; colonnes limitées à l'affichage |
| Recherche | Index trigramme (pg\_trgm) sur noms et téléphones ; recherche exacte sur les références |
| Tableaux de bord | Tables de synthèse mises à jour par événements, jamais de calcul sur 3 millions de colis à chaque affichage |
| PDF, Excel, SMS | Toujours dans le worker lourd, jamais dans la requête de l'utilisateur |
| Grandes tables | Découpage mensuel de `parcel_events`, `driver_positions`, `audit_log`, `notifications` |
| Connexions à la base | Pool par processus et limite par compte PostgreSQL, pour que la BI et les exports ne prennent jamais les connexions des scans et du débrief. Budget de départ sur 200 connexions : API 2 × 20, worker critique 10, worker lourd 10, rapports et exports 10, migrations et administration 10 ; le reste en marge. Pas de PgBouncer (section 4) |
| Rapports et exports | Lus avec le compte des rapports (délai 30 s), par un accès « lecture des rapports » distinct. Cet accès vise la base principale tant qu'il n'y a pas de réplica, puis la base de secours en lecture seule (section 16) : il suffit de changer une variable d'environnement |
| Cache | Référentiels, paramètres, tarifs et droits en cache Redis |
| Temps réel | Messages courts ; rechargement ciblé des données concernées seulement |
| Montée en charge | Ajouter un conteneur API ou worker suffit : ils ne gardent aucun état en mémoire |

### Mesure

Les temps de réponse, la taille des files de tâches, le retard des événements, le délai Live Rescue et les téléphones non synchronisés sont suivis dans Grafana, avec des alertes. Un test de charge (k6) simule une journée à **3 fois la charge prévue** (30 000 colis) avant la mise en production.

## 16. Infrastructure, déploiement et dimensionnement serveur

**En production : deux serveurs virtuels et un stockage S3.** Un serveur d'application (8 vCPU, 16 Go de mémoire) et un serveur de base de données (8 vCPU, 32 Go, disque NVMe de 500 Go). La pré-production tient sur un seul petit serveur. Cette configuration supporte environ **4 fois la charge prévue** (section 2), ce qui couvre la croissance sans changer d'architecture.

### Dimensionnement

| Serveur | Configuration | Ce qui tourne dessus | Justification |
| --- | --- | --- | --- |
| **Application** (production) | 8 vCPU, 16 Go de mémoire, SSD 100 Go | Nginx ; 2 conteneurs API (environ 1 Go chacun) ; worker lourd (environ 3 Go en pointe, à cause de Chromium pour les PDF) ; worker critique (environ 0,5 Go) ; Redis (2 Go réservés) ; Prometheus et Grafana (environ 1,5 Go) | Environ 10,5 Go utilisés en pointe ; 80 requêtes par seconde en pointe alors qu'un processus NestJS en traite plusieurs centaines ; les CPU servent surtout au rendu des PDF entre 07h00 et 08h30 |
| **Base de données** (production) | 8 vCPU, 32 Go de mémoire, SSD NVMe 500 Go | PostgreSQL seul | Environ 85 Go de données par an (section 2) : 500 Go couvrent plusieurs années avec les fichiers de journalisation ; 32 Go gardent en mémoire les données actives (colis des 30 derniers jours, index) ; quelques écritures par seconde seulement |
| **Stockage S3** | Environ 1 To sur 3 à 5 ans, versions activées | Photos et documents (environ 170 Go par an), Excel | Service géré de préférence ; sinon un serveur de stockage compatible S3 |
| **Pré-production** | 4 vCPU, 8 Go, SSD 100 Go | Tout sur un serveur, avec Docker Compose | Tests utilisateurs, essais de l'application Livreur |
| **Base de secours** (obligatoire avant le déploiement national, AV-24, DÉC) | Même taille que la base de production | Copie PostgreSQL en continu, prête à prendre le relais ; sert aussi de réplica en lecture seule pour la tour de contrôle, la recherche lourde et les exports | Reprise rapide en cas de panne ; décharge la base principale aux heures de pointe |

Réglages PostgreSQL de départ : `shared_buffers` 8 Go, `effective_cache_size` 24 Go, `max_connections` 200, `work_mem` 32 Mo. Redis : 2 Go maximum, aucune éviction, sauvegarde sur disque (AOF) activée. Ces valeurs sont ajustées après le test de charge.

### Organisation des conteneurs

```text
Serveur application (docker-compose.prod.yml)
  nginx         ports 80/443 ; certificats HTTPS ; sites portail et back-office ; proxy vers l'API ; WebSocket
  api-1, api-2     même image, commande main.api ; vérification de santé /health ; mem_limit 1,5 Go
  worker-critical  même image, commande main.worker, WORKER_QUEUES=events,driver-push,scheduled ;
                   vérification de santé interne ; mem_limit 1 Go
  worker-heavy     même image, commande main.worker,
                   WORKER_QUEUES=documents,imports-exports,webhooks,notifications ;
                   Chromium inclus ; vérification de santé interne ; mem_limit 4 Go
  redis            volume persistant, AOF ; mem_limit 2,5 Go
  prometheus, grafana, node-exporter

Serveur base de données
  postgres      volume NVMe ; sauvegarde continue vers un stockage externe
  (pgBackRest ou outil équivalent pour les sauvegardes)
```

Les deux sites web sont des fichiers statiques servis par Nginx. Exemple de domaines : un pour le portail, un pour le back-office, un pour l'API.

**Limites et redémarrage automatique (DT).** Chaque conteneur a une limite de mémoire (`mem_limit`), une politique de redémarrage (`restart: unless-stopped`) et une vérification de santé ; les valeurs ci-dessus sont des points de départ, ajustés après le test de charge. Les workers n'ont pas de route HTTP publique : leur vérification de santé lit un battement qu'ils écrivent régulièrement dans Redis (ou un petit port HTTP interne). Attention : avec Docker Compose (sans Swarm), un conteneur marqué *unhealthy* **n'est pas redémarré automatiquement** ; seul un processus qui s'arrête l'est. Chaque processus s'arrête donc de lui-même quand sa vérification interne échoue (perte durable de PostgreSQL ou de Redis, boucle bloquée), et Docker le relance. La pré-production applique déjà ce principe (`infra/docker/docker-compose.staging.yml`).

### Environnements

| Environnement | Où | Données |
| --- | --- | --- |
| Développement | Poste du développeur : `docker compose up` lance PostgreSQL, Redis, un stockage S3 local et un faux serveur e-mail ; les applications tournent en mode développement | Données de départ (24 gouvernorats, délégations, rôles) et données fictives |
| Tests automatiques | GitHub Actions, conteneurs jetables | Fictives |
| Pré-production | Serveur dédié | Fictives ou anonymisées ; jamais de vraies données personnelles |
| Production | Deux serveurs + S3 | Réelles |

### Déploiement

Le dépôt a **trois branches officielles**, une par étape du chemin vers la production ; il n'y a pas de branche `main` (section 17).

| Branche | Rôle | Reçoit | Déploie vers |
| --- | --- | --- | --- |
| `develop` | Intégration du travail en cours ; branche par défaut du dépôt | Les branches `feat/`, `fix/`, `chore/`, par demande de fusion | Aucun environnement (tests automatiques seulement) |
| `staging` | Version candidate | `develop`, par demande de fusion | Pré-production, automatiquement |
| `production` | Version en service | `staging`, par demande de fusion, après la journée pilote ou la validation en pré-production ; ou une correction urgente | Production, après validation humaine |

1. Une modification est fusionnée dans `develop` après les tests (section 19).
2. GitHub Actions construit l'image Docker du serveur et les deux sites web, les vérifie et les publie dans un registre d'images.
3. **Pré-production** : à chaque fusion dans `staging`, déploiement automatique, migrations, tests de bout en bout.
4. **Production** : à la fusion de `staging` dans `production`, après validation humaine. La production reçoit **l'image déjà testée en pré-production**, sans la reconstruire : ce qui tourne en production est exactement ce qui a été validé. Puis :
   1. sauvegarde immédiate de la base ;
   2. migrations appliquées par un conteneur dédié (jamais au démarrage de l'API) ;
   3. redémarrage de `api-1`, vérification de santé, puis `api-2` : aucune interruption ;
   4. redémarrage des deux workers, l'un après l'autre (les tâches en cours reprennent) ;
   5. tests rapides ; en cas d'échec, retour à l'image précédente.
5. Les migrations sont toujours compatibles avec la version précédente de l'application (on ajoute d'abord, on supprime dans une version suivante), ce qui rend le retour arrière sûr.
6. **Application Livreur** : construite par Expo (EAS). Les corrections sans changement natif sont diffusées directement aux téléphones. Le canal de mise à jour suit la branche : `staging` pour les téléphones de test, `production` pour la flotte.
7. **Correction urgente** : une branche `fix/` part de `production`, est fusionnée dans `production` avec les mêmes contrôles, puis reportée aussitôt dans `staging` et `develop`, pour que la correction ne disparaisse pas à la livraison suivante.

### Sauvegardes et restauration

| Élément | Méthode | Conservation proposée |
| --- | --- | --- |
| PostgreSQL | Sauvegarde complète chaque nuit + journaux en continu, ce qui permet de revenir à n'importe quelle minute | 30 jours, chiffrés, hors site (AV-24, DÉC) |
| Données anciennes | Partitions mensuelles détachées, exportées vers un stockage froid chiffré, puis retirées de la base ; purge automatique des positions GPS | Selon les durées de conservation (AV-12, en attente) |
| Stockage S3 | Versions des fichiers + copie vers un second lieu | Selon les durées légales (AV-12) |
| Redis | Sauvegarde AOF | Pas nécessaire au-delà : les événements sont aussi dans PostgreSQL |
| Configuration et secrets | Coffre de secrets de l'hébergeur, ou fichiers chiffrés | — |

Toutes les sauvegardes sont chiffrées et stockées hors du serveur de production. Une restauration complète est testée chaque trimestre sur la pré-production, suivie des contrôles comptables (section 12).

### Surveillance

- **Sentry** : erreurs du serveur, des deux sites et de l'application Livreur.
- **Grafana** : temps de réponse, objectifs 0,2 s et 2 s, files de tâches, retard des événements, mémoire et disque des serveurs, téléphones non synchronisés, SMS en échec.
- **Alertes métier** : débrief non équilibré après 19h30, journée de caisse non validée, écart dans les contrôles comptables, colis manquant navette.
- **Journaux** : format JSON (pino), avec identifiant de corrélation, conservés sur le serveur et archivés.

L'hébergeur et le pays d'hébergement restent à choisir (AV-13). L'architecture ne demande que des machines virtuelles, Docker et un stockage compatible S3. Avant la décision AV-13, l'équipe technique fournit un comparatif mensuel entre PostgreSQL géré et PostgreSQL auto-hébergé sur serveur virtuel, pour chacune des deux options d'hébergement (cloud en Europe avec déclaration INPDP, ou datacenter agréé en Tunisie) : coût, sauvegardes et PITR, base de secours, extensions disponibles (pg\_trgm), réglages des comptes (délais, limites de connexions), charge d'exploitation.

## 17. Organisation du projet et conventions pour Claude Code

Tout le code est dans **un seul dépôt** géré avec pnpm et Turborepo : 4 applications et 6 paquets partagés. Claude Code travaille de façon fiable parce que chaque dossier a ses règles écrites, que chaque tâche répétitive suit un modèle, et que des garde-fous automatiques bloquent les actions dangereuses. **Règle n°1 : chaque règle métier codée porte son numéro du cahier, et quand le cahier ne dit rien, Claude Code n'invente pas** : il ajoute la question dans `docs/open-questions.md`.

### Arborescence du dépôt

```text
droppex-os/
├─ CLAUDE.md                      guide principal de Claude Code
├─ .claude/
│  ├─ settings.json                autorisations et garde-fous (hooks)
│  ├─ rules/                       règles par dossier : backend, database, finance, frontend, mobile, tests, security
│  ├─ skills/                      modèles de tâches (tableau ci-dessous)
│  ├─ agents/                      relecteurs : architect, database, qa, security-reviewer, code-reviewer
│  └─ hooks/                       scripts des garde-fous
├─ .mcp.json                      outils externes autorisés
├─ apps/
│  ├─ api/                         serveur NestJS (section 6)
│  ├─ portal/                      portail web (section 13)
│  ├─ backoffice/                  back-office web (section 13)
│  └─ driver/                      application Livreur (section 14)
├─ packages/
│  ├─ contracts/                   schémas Zod de l'API, codes d'état, catalogue des droits et matrices,
│  │                               formats d'événements, codes d'erreur, openapi.json généré
│  ├─ domain/                      calculs partagés : millimes, frais F-01, téléphone et CIN (§3.2),
│  │                               score de volume F-02, carburant F-08 à F-11, Smart Paste
│  ├─ api-client/                  client généré par Orval (jamais modifié à la main)
│  ├─ ui/                          composants communs aux deux sites, champ de scan, lecteur de sons
│  ├─ i18n/                        traductions (français), formats des montants et des dates
│  └─ config/                      TypeScript, ESLint (dont frontières des modules), Prettier, Tailwind, Vitest
├─ e2e/                           Playwright (web) et Maestro (mobile)
├─ infra/
│  ├─ docker/                      Dockerfiles, docker-compose.dev.yml, docker-compose.prod.yml, docker-compose.staging.yml
│  ├─ nginx/                       configuration des domaines
│  ├─ monitoring/                  tableaux Grafana, règles d'alerte
│  └─ backup/                      configuration des sauvegardes, procédure de restauration
├─ docs/
│  ├─ spec/                        cahier des charges fonctionnel V5.0 (lecture seule)
│  ├─ technical/                   ce cahier des charges technique
│  ├─ adr/                         une fiche par décision technique
│  ├─ domain/                      cycle de vie du colis, écritures comptables, glossaire, codes RG et F
│  ├─ open-questions.md            ambiguïtés, responsable, décision
│  └─ runbooks/                    déploiement, retour arrière, incident, restauration, relance de la file des échecs
├─ .github/
│  ├─ workflows/                   ci.yml, deploy-staging.yml, deploy-production.yml, mobile.yml
│  └─ CODEOWNERS                   responsables des zones sensibles
├─ package.json  pnpm-workspace.yaml  turbo.json  .nvmrc  .env.example
└─ README.md
```

### Conventions de nommage

| Élément | Convention | Exemple |
| --- | --- | --- |
| Fichiers et dossiers | kebab-case | `transition-parcel.command.ts` |
| Classes, types, composants React | PascalCase | `ParcelStateMachine`, `RunsheetBuilder` |
| Variables et fonctions | camelCase | `codMillimes`, `validateRunsheet()` |
| Tables et colonnes PostgreSQL | snake\_case, tables au pluriel | `parcel_events.occurred_at` |
| Champs JSON de l'API | camelCase | `deliveryFeeMillimes` |
| Routes de l'API | kebab-case, pluriel, verbes pour les actions | `POST /runsheets/{ref}/validate` |
| Événements | `module.objet.action_au_passé` | `debrief.runsheet.closed` |
| Fonctions de droits | `module.fonction` | `ops.debrief.financial` |
| Codes d'erreur | MAJUSCULES\_AVEC\_TIRETS\_BAS | `RUNSHEET_BLOCKED_VEHICLE_IN_MAINTENANCE` |
| Codes métier | Ceux du cahier, sans traduction | `EXCR`, `CHQ_AGENCE`, `RG-OP-02` |
| Tests | Commencent par le numéro de la règle | `RG-OP-02 cas A : les colis non remis repassent en EXCR` |
| Branches Git et messages | Trois branches officielles : `develop`, `staging`, `production` (pas de `main`). Branches de travail `feat/`, `fix/`, `chore/`, créées depuis `develop` (depuis `production` pour une correction urgente) ; messages au format Conventional Commits | `feat(lastmile): conditions bloquantes du Runsheet` |

### Ce que Claude Code lit (fichiers CLAUDE.md)

| Fichier | Contenu |
| --- | --- |
| `CLAUDE.md` (racine) | Présentation, les 8 règles d'or (section 1), stack, carte des modules, conventions, commandes (`pnpm dev`, `pnpm generate`, `pnpm typecheck`, `pnpm test`, `pnpm test:int`, `pnpm e2e`, `pnpm db:migrate:dev` en local uniquement), actions interdites, liens vers la documentation |
| `apps/api/CLAUDE.md` | Forme d'un module, chemin d'une requête, transactions, anti-doublon, événements, migrations |
| `apps/api/src/modules/<module>/CLAUDE.md` | Objectif du module, tables, règles avec leurs numéros, événements, pièges |
| `apps/portal/CLAUDE.md`, `apps/backoffice/CLAUDE.md` | Rôle de chaque bibliothèque (section 13), droits et offre, postes de scan, traductions |
| `apps/driver/CLAUDE.md` | File d'actions, contrôles hors réseau, FCM, photos |
| `packages/contracts/CLAUDE.md` | Versions, régénération, compatibilité |

### Règles par dossier (`.claude/rules/`)

| Règle | S'applique à | Points clés |
| --- | --- | --- |
| backend | `apps/api/**` | Une action par fichier ; base seulement dans `infrastructure/` ; autres modules seulement par `public/` ; chaque route déclare droit, périmètre et anti-doublon ; heure par l'horloge injectable |
| database | `apps/api/prisma/**` | Montants en millimes BIGINT ; table dans le fichier de son module et dans `ownership.json` ; migrations en deux temps ; jamais modifier une migration appliquée |
| finance | modules `finance`, `debrief`, `offices` | Écritures équilibrées ; aucune modification ni suppression ; clé unique par écriture ; tests renforcés |
| frontend | `apps/portal/**`, `apps/backoffice/**`, `packages/ui/**` | Données seulement par le client généré ; filtres dans l'URL ; tous les textes traduits |
| mobile | `apps/driver/**` | Chaque geste est une action en file avec identifiant unique ; pas d'appel direct depuis un écran |
| tests | dossiers de tests | Nom = numéro de règle ; vraie base PostgreSQL pour l'intégration |
| security | partout | Jamais lire ni afficher un secret ; jamais affaiblir un contrôle pour faire passer un test ; aucune donnée personnelle dans les journaux |

### Modèles de tâches (`.claude/skills/`)

| Modèle | Fait | Terminé quand |
| --- | --- | --- |
| `create-module` | Toute la structure d'un module et ses frontières | Contrôles verts, aucune dépendance en boucle |
| `add-endpoint` | Schéma Zod, contrôleur, action, droit, périmètre, anti-doublon, régénération, test, ligne de matrice | Client généré à jour, tests verts |
| `add-entity` | Table, migration, accès, fabrique de test | Migration OK sur base vide et sur base existante |
| `add-transition` | Transition de colis, contrôle, événement, documentation | 1 000 séquences aléatoires sans erreur |
| `add-page` | Page, route gardée, données, traductions, états de chargement, vide et erreur, test | Visible pour un rôle autorisé, absente pour un rôle Masqué |
| `crud-feature` | Les trois précédents pour une gestion de fiches simple | Idem |
| `write-tests` | Bon type de test, nommé par numéro de règle | Chaque nouvelle règle a son test |
| `review-change` | Lance les relecteurs et résume | Liste de remarques |
| `architecture-check` | Compare la modification aux décisions et aux frontières | Conforme ou liste des écarts |

### Relecteurs (`.claude/agents/`) et garde-fous (`.claude/settings.json`)

| Relecteur | Peut | Rôle |
| --- | --- | --- |
| architect | Lire | Prépare les changements multi-modules ; repère les questions ouvertes |
| database | Lire, modifier `prisma/` | Tables, index, migrations, rapidité des requêtes |
| qa | Lire, écrire et lancer des tests | Tests manquants, transitions non couvertes |
| security-reviewer | Lire | Droits, périmètres, fuites, fichiers, secrets |
| code-reviewer | Lire | Justesse, conventions, doublons |

Toute modification dans `finance`, `debrief` ou `identity`, dans les migrations Prisma ou dans les règles ESLint de frontières passe par security-reviewer **et** code-reviewer.

| Garde-fou | Moment | Effet |
| --- | --- | --- |
| Mise en forme | Après chaque fichier modifié | Prettier et ESLint sur le fichier |
| Fichiers protégés | Avant modification | Bloque `packages/api-client/**`, `docs/spec/**`, migrations appliquées, fiches de décision acceptées |
| Commandes dangereuses | Avant une commande | Bloque migrations hors local, `DROP`, `TRUNCATE`, `git push --force`, suppressions massives, tout accès à la production |
| Secrets | Avant lecture | Bloque `.env*` et fichiers de clés |
| Vérification finale | Fin de tâche | Types et tests des parties modifiées ; tant que ce n'est pas vert, le travail continue |
| Contrats à jour | Fin de tâche si `contracts` a changé | Régénération et vérification qu'il ne reste aucune différence |

**Outils externes (MCP)** : GitHub (limité à ce dépôt), PostgreSQL (base locale uniquement, lecture seule), Playwright (local et pré-production, comptes de test), Sentry (lecture seule). Les noms et le format de ces fonctions de Claude Code sont à vérifier dans sa documentation au moment de la mise en place.

### Protection des branches officielles et contrôles bloquants

Les trois branches officielles (`develop`, `staging`, `production`, section 16) sont protégées. Il n'y a pas de branche `main`.

| Règle | Contenu |
| --- | --- |
| Aucun envoi direct | Les trois branches n'acceptent que des demandes de fusion ; ni envoi direct, ni réécriture (`push --force`), ni suppression ; la branche source doit être à jour avant la fusion |
| Sens des fusions | `feat/`, `fix/`, `chore/` → `develop` → `staging` → `production`. Seule exception : une correction urgente `fix/` → `production`, reportée ensuite dans `staging` et `develop`. Toute autre fusion vers `staging` ou `production` est refusée |
| Contrôles obligatoires | Types ; ESLint, dont les frontières des modules et `import/no-cycle` ; test `ownership.json` ; tests unitaires, d'intégration et de droits. Un seul échec bloque la fusion, quelle que soit la branche cible. Vers `staging` et `production`, les tests de bout en bout s'ajoutent |
| Accord pour la production | Une fusion vers `production` demande l'accord du responsable désigné, après la validation en pré-production (journée pilote pour la fin d'une étape, section 19) |
| Zones sensibles | Un fichier `CODEOWNERS` désigne le responsable de `modules/finance`, `modules/debrief`, `modules/identity`, `prisma/migrations` et `eslint.config.mjs`. Son accord est obligatoire, en plus de security-reviewer et code-reviewer |
| Contrôle ou relecture | Le modèle de tâche `architecture-check` aide à relire, mais il n'est pas un contrôle bloquant de la CI, car il n'est pas déterministe. Le blocage repose sur ESLint et sur le test `ownership.json`, qui donnent toujours le même résultat |
| Taille de l'équipe | Une double validation **humaine** demande deux personnes habilitées. Tant que l'équipe n'a qu'un développeur, la règle est : l'accord du responsable désigné, plus les relecteurs automatiques |

La mise en place de la CI et de ces règles sur GitHub se fait sur demande explicite, au moment prévu par l'étape 0 (section 18).

### Méthode de travail avec Claude Code

1. Lire le § du cahier et le `CLAUDE.md` du module ; vérifier `docs/open-questions.md`.
2. Planifier (avec le relecteur architect si plusieurs modules sont touchés) ; le plan cite les numéros de règles.
3. Construire avec le modèle de tâche adapté.
4. Laisser tourner les garde-fous jusqu'au vert.
5. Relire avec `review-change`.
6. Ouvrir une demande de fusion : règles couvertes, questions touchées, migrations. Validation humaine obligatoire ; la finance, la sécurité et les migrations demandent l'accord d'un responsable désigné.

**Définition de « terminé »** : types et contrôles verts, tests verts (dont les tests de droits), client API à jour, traductions présentes, documentation du module mise à jour, aucune question ouverte contournée.

## 18. Ordre de développement

Le développement suit 7 étapes, dans l'ordre des dépendances métier. **Premier objectif : une journée complète dans une seule agence** — un colis créé, ramassé, reçu au quai, livré et débriefé jusqu'à ENCS, avec des comptes justes. Chaque étape suivante étend cette boucle. Une étape ne démarre que lorsque ses ambiguïtés (section 20) sont tranchées. **La mise en production attend en plus AV-12 (durées de conservation) et AV-13 (hébergement)** : ces deux points ne bloquent pas le code, car la pré-production n'utilise que des données fictives (section 16). Aucune durée n'est donnée : elle dépend de la taille de l'équipe.

```mermaid
flowchart LR
  E0["Étape 0<br/>Fondations"] --> E1["Étape 1<br/>Journée complète<br/>dans une agence"]
  E1 --> E2["Étape 2<br/>Réseau et<br/>hors réseau"]
  E1 --> E3["Étape 3<br/>Finance"]
  E2 --> E4["Étape 4<br/>SAV et<br/>Live Rescue"]
  E3 --> E4
  E2 --> E5["Étape 5<br/>Pro, Office,<br/>intégrations"]
  E3 --> E5
  E3 --> E6["Étape 6<br/>Flotte, RH,<br/>Direction, CRM"]
  E4 --> E6
```

Les étapes 2 et 3 peuvent avancer en parallèle. L'étape 6 a besoin de la finance (retenues sur paie) et du SAV (plaintes « Comportement employé »). Le socle Flotte et les indicateurs opérationnels de la Direction sont avancés à l'étape 2, car ils n'ont besoin que des opérations ; les indicateurs financiers attendent le grand livre complet (étape 3).

| Étape | Contenu | Terminée quand | À trancher avant |
| --- | --- | --- | --- |
| **0. Fondations** | Dépôt, branches `develop`, `staging` et `production` protégées, CI, Docker Compose, configuration Claude Code ; cœur du serveur (erreurs, transactions, anti-doublon, outbox, BullMQ avec workers critique et lourd, horloge, paramètres et interrupteurs de fonctionnalités, audit) ; comptes PostgreSQL par usage avec leurs délais et limites de connexions ; accès « lecture des rapports » ; connexion, rôles, droits et périmètres ; référentiel géographique (24 gouvernorats, délégations, agences, circuits) ; service de documents PDF ; cœur du grand livre ; squelettes des deux sites et de l'application Livreur ; pré-production | Une route protégée fonctionne de bout en bout ; un événement arrive à l'écran ; une écriture comptable passe les tests ; un PDF est produit ; déploiement en pré-production réussi | Aucun (AV-24 décidé ; AV-12 et AV-13 bloquent la mise en production) |
| **1. Journée complète dans une agence** | Comptes clients (minimum) ; création de colis Lite (tailles P, M, G, TG), bordereaux A4 ; demande de Pick-up et manifestes ; console de dispatch ; scan de ramassage (avec réseau) ; réception quai, rectification de taille, sons, changement d'opérateur par PIN ; tri vers les bacs ; Runsheet Builder et ses 5 conditions (congé et état véhicule en version simple, forçage par élévation) ; prise en charge par scan du QR Code Maître ; livraison avec réseau ; débrief physique et financier ; ENCS avec écritures ; outils Search et Parcel manifest | Le scénario « journée complète » (section 19) passe ; une journée pilote réelle avec Chef Dépôt, magasinier, dispatcher, caissier et livreurs | OP-06 (tarif TG), OP-07, OP-09, OP-14, OP-15, OP-20, AV-16, AV-23 |
| **2. Réseau et hors réseau** | Sacs, scellés, navettes, RDEP, alerte colis manquant ; verrou multi-cartons ; retours PRTR → RTRN → REX ; échanges E… ; circuit des chèques ; Inventaire Flash ; application Livreur hors réseau avec conflits ; Morning Start ; GPS ; suivi en direct de l'agence ; Pick-up ajoutés en tournée. **Socle Flotte** : véhicules et statuts (ACTIF, ENTRETIEN, ACCIDENTEE), prix du carburant datés, kilométrage et carburant du Morning Start, carburant corrigé (F-08 à F-11). **Indicateurs opérationnels de la Direction** : volumes, taux de livraison, colis bloqués 48 h, retards (tables `kpi_daily_*`) | Un colis traverse deux agences et revient à son marchand ; un livreur fait sa tournée sans réseau et se synchronise sans erreur ; le tableau carburant retrouve l'exemple du §12.6 | OP-05, OP-06 (liste des codes Linehaul), OP-10, OP-13, OP-21, AV-01, AV-05, AV-09, AV-10, AV-14, AV-15, AV-18, AV-25, AV-28, AV-29, AV-31 |
| **3. Finance** | Modes de facturation, Pack Prépayé, états F…, Etat\_Client.xlsx, factures, file des virements, PAYE, DailyCash et caisse des bureaux, versements, rapprochements, menu Bank Lite | Totaux conformes aux résultats de référence ; aucun écart comptable sur un mois de test | OP-01, OP-02, OP-12, AV-08, AV-19, AV-32 |
| **4. SAV et Live Rescue** | Plaintes et SLA, cockpit agent, modifications à chaud A/B/C, annulations cas 1 à 3, échange non reçu, perte et avarie avec avoirs, Live Rescue Pro, chemin des 2 s | Tous les cas d'annulation passent de bout en bout, téléphone compris ; objectif de 2 s tenu | OP-03, OP-11, AV-20 |
| **5. Pro Sender, Office, intégrations** | Équipe et droits Pro, journal d'audit Pro, catalogue, Order ID, étiquettes thermiques, Scan-to-Manifest, multi-boutiques et multi-entrepôts, trésorerie Pro, Trust Score ; Droppex Office complet ; RG-LITE-15J et upsell ; import Excel avec correction ; API publique, Shopify, WooCommerce, PrestaShop | Une équipe Pro, un Office et une boutique connectée fonctionnent en pré-production avec le vrai matériel | OP-04, OP-08, OP-16, AV-04, AV-07, AV-11, AV-22 |
| **6. Flotte, RH, Direction, CRM** | Flotte complète pour 180 véhicules, en plus du socle de l'étape 2 (documents, fournisseurs, entretiens, amendes, récidivistes, cartes carburant) ; RH et éléments de paie ; tour de contrôle Direction (indicateurs financiers et analyses) ; CRM, contrats, affiliation | Une période de paie se clôture avec toutes ses retenues reliées à leur source ; les amendes retrouvent leur conducteur | AV-02, AV-26, AV-30, AV-33 |

**À chaque étape** : tests de droits pour chaque nouvelle route, mise à jour de `docs/open-questions.md`, surveillance des nouveaux parcours, et essai par de vrais utilisateurs avant de déclarer l'étape terminée.

## 19. Stratégie de tests

L'effort de test se concentre là où une erreur coûte de l'argent ou fait perdre un colis : **le cycle de vie du colis, le grand livre, le débrief, les transferts entre agences et les droits d'accès**. Ces parties sont testées sur une vraie base PostgreSQL et avec des milliers de cas générés automatiquement. Aucune modification n'est fusionnée si un test échoue.

### Les niveaux de tests

| Niveau | Outil | Ce qui est vérifié | Quand |
| --- | --- | --- | --- |
| Règles pures | Vitest | Formules F-01 à F-16 ; contrôles de chaque transition ; équations du débrief ; contrôle du téléphone et du CIN ; Smart Paste | À chaque modification (quelques secondes) |
| Cas aléatoires | fast-check | Des milliers de suites d'actions : un colis n'atteint jamais un état imprévu ; chaque changement d'état a exactement un événement ; le grand livre reste équilibré | À chaque modification |
| Intégration | Vitest, Testcontainers (PostgreSQL et Redis réels) | Actions métier complètes : transactions, verrous, anti-doublon, `outbox`, filtres de périmètre | Chaque demande de fusion |
| Contrats d'API | Générés depuis OpenAPI | Chaque réponse respecte son schéma ; le client généré est à jour | Chaque demande de fusion |
| Droits | Générés depuis les matrices | Chaque route × chaque rôle × chaque périmètre : autorisé, refusé ou filtré ; aucune fuite entre agences ni entre marchands | Chaque demande de fusion |
| Simultanéité | Clients en parallèle | Deux transitions sur un même colis ; Fast-Pass envoyé deux fois ; deux Runsheets validés en même temps dans une agence ; numéros de facture sous charge | Chaque demande de fusion |
| Temps réel | Client Socket.IO de test | Bonnes salles ; message après validation de la transaction ; rechargement après coupure ; délai Live Rescue | Chaque demande de fusion |
| Documents | Comparaison de données | Totaux des factures, Runsheets (COD attendu, cartons, échanges) et états F… comparés à des résultats de référence | Chaque demande de fusion |
| Parcours web | Playwright | Parcours clés de chaque public ; postes de scan pilotés par une douchette simulée et les touches F2/F3 | Modifications du web, et chaque nuit |
| Mobile | Jest (file d'actions, synchronisation) ; Maestro sur émulateur | Livraison hors réseau puis synchronisation ; conflit sur colis annulé ; verrou d'échange ; alerte STOP ; Morning Start | Modifications du mobile, et chaque nuit |
| Charge | k6 | 3 fois la charge prévue : scans au quai, Runsheets à 07h00, débriefs du soir, synchronisation de 700 téléphones | Avant la mise en production, puis avant chaque changement d'infrastructure |

### Scénarios de non-régression obligatoires

1. **Cycle de vie** : un test pour chaque ligne du §2.2, et un pour chaque refus (sirène sur colis déjà LIVR ou REX, verrou multi-cartons, zone C fermée, conditions bloquantes du Runsheet, annulations du §13.4).
2. **Entre agences** : EDEP → sac → scellé → TRNS → RDEP ; colis manquant après 2 h ; erreur de tri refusée ; reroutage (scénario C du §13.3).
3. **Journée complète de caisse** : livraisons en espèces et par chèque, un écart de caisse, une clôture forcée, DailyCash, versement bancaire, état, facture, virement. À la fin : chaque compte au bon solde, chaque livreur à 0,000 DT, chaque marchand crédité à 100 %.
4. **Retours et échanges** : PRTR → RTRN → REX avec le bon et le mauvais code ; échange avec E… scanné au débrief.
5. **Hors réseau** : tournée entière sans réseau ; actions envoyées deux fois ; actions dans le désordre ; colis annulé pendant la coupure.
6. **Flotte** : l'exemple du §12.6 (205 TU 1494 : 280 km, 22,68 L, 8,10 L/100 km, 17,857 DT/100 km) ; kilométrage inférieur refusé ; plus de 1 000 km dans la journée demande une confirmation.
7. **Temps** : cut-off à 13h59 et 14h00 ; J+12 et J+15 ; délais SLA ; tous exécutés avec une fausse horloge.
8. **Prise en charge du Runsheet** (AV-21) : aucun colis en ENCR avant le scan du QR Code Maître ; un second scan par un autre livreur est refusé ; un scan envoyé deux fois n'a d'effet qu'une fois.
9. **Isolation des workers** : un lot de 500 bordereaux en cours ne retarde pas un message `driver-push` au-delà de l'objectif de 2 s (test de charge).
10. **Délais SQL** : une requête du compte applicatif qui dépasse 5 s est interrompue, renvoie une erreur propre et ne laisse aucun verrou ni aucune écriture partielle.
11. **Corrections** (AV-03) : « Remove state » et « Bulk update » ajoutent un événement CORRECTION avec motif, sans jamais effacer ni modifier une ligne de `parcel_events`.

### Règles d'écriture des tests

- Le nom de chaque test commence par le numéro de la règle du cahier (`RG-OP-02`, `F-03`, `§13.4 cas 3`).
- Les données de test sont créées par des fabriques partagées (colis, Runsheet, débrief), jamais copiées d'un test à l'autre.
- Les tests d'intégration utilisent une vraie base PostgreSQL, jamais une base simulée.
- L'heure est toujours fournie par une fausse horloge.
- Aucun test ne dépend d'un service externe réel (SMS, FCM, WhatsApp) : ils sont remplacés par des doublures.

### Tests d'acceptation par les utilisateurs

Chaque étape (section 18) se termine par une journée pilote en pré-production avec de vrais utilisateurs (Chef Dépôt, magasinier, caissier, livreurs, marchand, agent SAV) et le vrai matériel (douchettes, imprimantes, téléphones).

## 20. Ambiguïtés à valider

La v1.0 relevait 54 points : les 21 points ouverts du cahier (OP) et 33 ambiguïtés (AV). La v1.1 en ajoute 6 (AV-34 à AV-39). **Les décisions sont consignées dans `docs/open-questions.md`, qui fait foi** ; les lignes décidées portent ci-dessous la mention **DÉC**, et OP-06 la mention **Partiel**. Les autres restent ouvertes. Quand une proposition par défaut existe, elle est indiquée, mais elle ne sera appliquée qu'après validation. Chaque ligne indique l'étape (section 18) qu'elle bloque.

| Statut au 08/12/2026 | Points |
| --- | --- |
| Décidés (8) | AV-03, AV-06, AV-17, AV-21, AV-24, AV-27, OP-19 ; OP-06 en partie |
| Ouverts, bloquant la mise en production | AV-12, AV-13 |
| Ouverts, bloquant l'étape 1 | OP-06 (tarif TG), OP-07, OP-09, OP-14, OP-15, OP-20, AV-16, AV-23 |
| Ajoutés en v1.1 | AV-34 à AV-39 |

### Points ouverts du cahier (§19)

| N° | Sujet | Impact technique | Étape |
| --- | --- | --- | --- |
| OP-01 | Formule du DailyCash (Total débrief, solde précédent, dépenses, Reste caisse) et pièces jointes | Calcul de `cash_days` | 3 |
| OP-02 | DailyCash « client A », identifiant saisi dans le profil expéditeur | Champ et regroupement inconnus | 3 |
| OP-03 | Périmètre du Live Rescue (champs modifiables, livreur actif seulement, COD) | Types d'`interventions` autorisés | 4 |
| OP-04 | Retrait en relais seulement si COD = 0, ou encaissement au guichet | Caisse Office et écritures | 5 |
| OP-05 | Plafond d'espèces livreur actif ou non ; versement intermédiaire | Jauge du Runsheet Builder, bandeau livreur | 2 |
| OP-06 | Bordereau : supprimer « DOM ONP P », taille TG (sans tarif), codes Linehaul. **Partiel** : « DOM ONP P » supprimé, taille TG ajoutée, codes TUN-SOU, SOU-MED, SFX-JEN ; restent le tarif TG et la liste complète des codes | Tailles, tarifs, `linehaul_routes`, modèles de bordereau | 1 (tarif TG) et 2 (codes) |
| OP-07 | Champs Access Management : coûts par taille, nature produit, date de naissance, type client A/B/C | Table `tariffs`, fiche compte | 1 |
| OP-08 | Seuil d'upsell : 15–20 ou 20+ colis/jour | Paramètre | 5 |
| OP-09 | Format A4 économique : 2 ou 4 par page selon l'offre | Modèles de bordereau | 1 |
| OP-10 | Horaires de réception quai : 15h–21h ou 15h–19h | Rapports | 2 |
| OP-11 | Délai avant PERDU : 48 h ou 72 h | Paramètre du protocole de perte | 4 |
| OP-12 | Format des références F… (avec l'année ou non) | Séquence | 3 |
| OP-13 | Preuve d'échange : scan, photo ou les deux | Contrôle mobile et serveur | 2 |
| OP-14 | Liste des types de marchandise (Lite et Office diffèrent) | Table de référence | 1 |
| OP-15 | Suppléments de taille HT ou TTC. Recommandation reçue, non encore décidée : TTC côté marchand, décomposé HT/TVA sur la facture | Calcul des frais et factures | 1 |
| OP-16 | Contenu du widget « Caisse du jour » de l'Office | Un élément d'écran | 5 |
| OP-17 | RG-TMS-DEB absent du catalogue des règles | Documentation | — |
| OP-18 | Deux « Module 6 » dans Pro Sender | Documentation | — |
| OP-19 | Qui peut forcer un livreur indisponible, avec quelle trace. **DÉC** : uniquement par élévation superviseur, motif obligatoire tracé dans `audit_log`, notification à la RH | Droit et validation superviseur | 1 |
| OP-20 | Ordre des lignes du Runsheet : optimisation ou regroupement des adresses semblables | Algorithme de tri | 1 |
| OP-21 | Afficher ou non le COD sur le pin bleu | Écran carte du livreur | 2 |

### Ambiguïtés relevées dans ce document

| N° | Question | Proposition par défaut (à valider) | Étape |
| --- | --- | --- | --- |
| AV-01 | **180 véhicules Droppex (150 légers, 30 camions) pour environ 230 tournées par jour.** Les 180 véhicules comprennent-ils les véhicules des sous-traitants (§12.4) ? Sinon, combien de livreurs roulent avec leur propre véhicule, et ces véhicules sont-ils suivis dans la Flotte (carburant, amendes) ? Les téléphones sont-ils Android uniquement, fournis par Droppex ? | Tout véhicule utilisé en tournée est enregistré dans la Flotte, avec le type de propriété Droppex ou Sous-traitant (§12.4) ; application Android d'abord | 2 (socle Flotte et téléphones) |
| AV-02 | L'arabe (écriture de droite à gauche) est-il demandé, pour quels publics ? | Français seul au lancement ; code prêt pour l'arabe | 6 |
| AV-03 | Les outils TMS « Remove state » et « Bulk update » (§8.9) effacent ou écrasent des états, ce qui contredit le journal non modifiable (§17.6) | **DÉC** : correction tracée (événement compensatoire avec motif obligatoire), droit Validation, jamais d'effacement | 1 |
| AV-04 | État du colis entre ENCR et « Disponible au Droppex Office » ; que se passe-t-il après 48 h en relais ? | Aucune : à définir | 5 |
| AV-05 | L'échange E… a ses propres statuts (§4.6.2) | Objet séparé lié au S…, avec ses statuts | 2 |
| AV-06 | Postes partagés du dépôt : comment changer rapidement d'opérateur ? | **DÉC** : code PIN personnel de 4 à 6 chiffres | 1 |
| AV-07 | Dropship Lite « web et mobile » : site adapté au téléphone, ou vraie application ? | Site adapté et installable | 5 |
| AV-08 | Taux de TVA, mentions légales, facture électronique, logiciel comptable destinataire des exports ; existence d'un compte bancaire dédié aux fonds des marchands (compte de cantonnement) et écritures qui le mouvementent | Aucune : avis du comptable | 3 |
| AV-09 | Preuve d'appel du livreur (§7.4) : un téléphone ne permet pas de prouver qu'un appel a abouti | Enregistrer « appel lancé depuis l'application » ; ou service téléphonique dédié | 2 |
| AV-10 | Source des limites ou du centre de chaque délégation pour le géofencing à 1 km | Centre de la délégation et rayon | 2 |
| AV-11 | Base légale du Trust Score et du géocodage (historique partagé entre marchands) ; seuils vert, orange, rouge | Fonction désactivée tant que non validée | 5 |
| AV-12 | Durées de conservation : colis, GPS, photos, audit, données RH | Proposition à l'étude (« à ajuster ») : colis, factures, grand livre, audit, RH 10 ans ; photos de preuve 2 ans puis archivage froid ; GPS détaillé 6 mois avec purge automatique | Mise en production |
| AV-13 | Protection des données (INPDP) ; obligation d'héberger en Tunisie ; choix de l'hébergeur | Option A : cloud en Europe et déclaration INPDP ; option B : datacenter agréé en Tunisie. Comparatif PostgreSQL géré ou auto-hébergé à fournir (section 16) | Mise en production |
| AV-14 | Fournisseur de cartes et de géocodage (coût, adresses tunisiennes) | À comparer | 2 |
| AV-15 | Colis livré hors réseau alors qu'il a été annulé pendant la coupure | Livraison enregistrée, conflit signalé au Chef Dépôt et au SAV | 2 |
| AV-16 | Modèles d'imprimantes (quai, Offices, marchands Pro) et impression sans fenêtre de dialogue | Tester tôt avec le vrai matériel | 1 |
| AV-17 | RET\_DEP est-il un état ou un libellé ? « Livré Chq » est-il un état ? | **DÉC** : RET\_DEP = action menant à TNT1 ou TNT2 ; Livré Chq = LIVR + mode de paiement CHEQUE | 1 |
| AV-18 | Cycle de vie du service « Récupération (Return) » (§4.5.2, §5.8), absent du §2.2 | Aucune : à définir | 2 |
| AV-19 | Pack Prépayé recrédité de +1 quand un colis est détaché du manifeste (RG-OP-02 cas A) ? | Oui, comme une annulation | 3 |
| AV-20 | Qui peut modifier le COD (« profils autorisés ») ; accord du marchand si c'est le SAV ? | Marchand Pro autorisé et Superviseur SAV, tout tracé | 4 |
| AV-21 | Runsheet « sans nom » : qui est responsable de l'argent avant le scan ? | **DÉC** : aucun colis ne passe en ENCR ni ne sort du dépôt avant le scan du QR Code Maître par le livreur | 1 |
| AV-22 | Connecteurs e-commerce : modules publiés sur Shopify, WooCommerce, PrestaShop, ou API seule ? | API publique d'abord | 5 |
| AV-23 | Fournisseurs SMS et WhatsApp, et modèles de messages validés | À choisir | 1 |
| AV-24 | Perte de données tolérée, durée d'interruption tolérée, disponibilité visée (99,5 % proposé), conservation des sauvegardes (30 jours proposés) | **DÉC** : 99,5 % de 06h00 à 22h00 ; sauvegarde quotidienne et PITR de 30 jours, chiffrés et hors site ; base de secours avant le déploiement national | 0 |
| AV-25 | Les « voitures » et « camions » correspondent-ils aux catégories du cahier (Fourgonnette, Camion, Voiture Commerciale, §12.4) ? Quelle capacité pour chacune ? | Catégories du cahier, capacité paramétrable | 2 (socle Flotte) |
| AV-26 | Paie : le Module 7 renvoie au « Cahier des Charges Fonctionnel - Iberis HR x Droppex », qui n'a pas été fourni. Quelles règles de calcul appliquer (barèmes CNSS, IRPP, CSS, contrats CIVP et Karama, décompte des sous-traitants) ? | Calcul automatique dans Droppex OS, comme le demande le Module 7 ; fournir le cahier Iberis HR x Droppex avant l'étape 6. Dire aussi s'il décrit le générateur de contrats et kits légaux RH demandé en v1.1 (« sous-module 7.9 », section 21) | 6 |
| AV-27 | Les 500 utilisateurs incluent-ils les marchands, leurs équipes et les Offices ? | **DÉC** : non. 500 utilisateurs internes (personnel et livreurs) ; environ 700 utilisateurs marchands et Offices comptés en plus (section 2) | 0 |

Ambiguïtés ajoutées après le contrôle avec les 10 cahiers officiels (section 21) :

| N° | Question | Proposition par défaut (à valider) | Étape |
| --- | --- | --- | --- |
| AV-28 | Les alertes Live Rescue citent « Adresse incomplète » et « Refus pour écart de prix » (DS-04), mais ces motifs n'existent pas dans la liste de l'application Livreur (DS-06) | Liste unique de motifs dans `failure_reasons`, complétée de ces deux motifs | 2 |
| AV-29 | Lot retour non remis (boutique fermée, Bac C du débrief) : quel état pour le lot et ses colis quand il revient au dépôt ? Aucune transition RTRN → … n'est décrite (§2.2) | Retour à PRTR, réaffectable le lendemain | 2 |
| AV-30 | « Top 20 clients par marge nette » (§9.2) : quels coûts déduire (paie livreurs, carburant, commissions) ? | Chiffre d'affaires seulement jusqu'à définition | 6 |
| AV-31 | Réception d'un sac : un seul scan du sac valide les colis en RDEP (DS-07), ou chaque colis est bippé au désensachage (DS-02, DS-08) ? | Scan du sac puis bip colis par colis (version détaillée DS-08) | 2 |
| AV-32 | Retenue à la source (RAS) : taux et cas d'application (sous-traitants, clients B2B en facturation mensuelle, fournisseurs flotte) | Taux en paramètres datés ; cas à confirmer par le comptable | 3 |
| AV-33 | Fournisseurs flotte : Droppex OS enregistre-t-il les factures et les règlements (« Lecture & Paiement », §12.1), ou seulement les coûts d'entretien ? | Factures et règlements enregistrés, sans virement bancaire automatique | 6 |

Ambiguïtés ajoutées en v1.1, à partir des demandes reçues lors de la validation de la v1.0 (section 21). Les trois premières sont **structurantes** (argent, droits, sécurité) :

| N° | Question | Proposition par défaut (à valider) | Étape |
| --- | --- | --- | --- |
| AV-34 | Essai Pro Sender de 7 jours, puis 30 DT par mois : DS-03 §9.2 cite un bouton « Essai / Abonnement » sans durée ni prix, et aucun mode de facturation de DS-07 §3.1 ne prévoit d'abonnement. Quel prix, quelle TVA, quel mode de paiement (retenue sur le COD ?), et que deviennent les sous-comptes, les utilisateurs et les fonctions Pro au retour en Lite ? | Aucune : à spécifier dans DS-04 ou DS-07. Seule la colonne `accounts.trial_ends_at` existe ; durée et prix seront des paramètres | 5 |
| AV-35 | Sous-comptes Pro : validation par le Directeur Commercial avant activation ? DS-04 §10 laisse le gérant Pro les créer seul. Si oui : délai, refus, usage du sous-compte avant validation ? | Aucune : création libre, comme DS-04, tant que la règle n'est pas écrite | 5 |
| AV-36 | Rotation des mots de passe tous les 60 jours pour le personnel interne : maintenue malgré l'OWASP ASVS 2.1.10 ? | Non. Si elle est maintenue : durée en paramètre, désactivée par défaut, personnel du siège et des agences seulement (pas les livreurs ni les postes à PIN) | 0 |
| AV-37 | Le CIN doit-il être unique entre comptes marchands ? | Index non unique sur `cin_hash` | 1 |
| AV-38 | Faut-il alerter quand un même RIB est utilisé par plusieurs marchands ? | Non ; pas de colonne `rib_hash` | 3 |
| AV-39 | Comptes du personnel : la RH les crée depuis la fiche employé ; l'attribution des rôles reste-t-elle à l'Access Management ? | Oui : la RH crée, l'Access Management attribue les rôles | 0 |

### Prochaine étape

Trancher en priorité AV-12 et AV-13 (avant la mise en production), AV-36 et AV-39 (connexion du personnel, étape 0), puis les points ouverts de l'étape 1 : OP-06 (tarif TG), OP-07, OP-09, OP-14, OP-15, OP-20, AV-16, AV-23, AV-37. Les décisions sont consignées dans `docs/open-questions.md`, puis ce cahier est mis à jour.

## 21. Annexe — Contrôle de conformité avec les cahiers fonctionnels officiels

**Résultat : le cahier technique couvre l'ensemble des fonctionnalités des 10 cahiers officiels, après 16 compléments apportés le 04/12/2026.** Aucune fonctionnalité n'a été retirée. Une proposition par défaut contredisait un cahier source (la paie, AV-26) et a été corrigée. Le contrôle a aussi relevé 4 contradictions entre cahiers et 2 points non traités, ajoutés en section 20 (AV-28 à AV-33).

### Cahiers comparés

| Réf. | Cahier officiel | Résultat |
| --- | --- | --- |
| DS-01 | Abréviations, États & Codes V5.0 | Conforme ; ajout de la retenue à la source (RAS) |
| DS-02 | Droppex TMS Core V5.0 | Conforme ; ajout du mode de ramassage (sous réserve de pointage quai ou pointé contradictoirement) |
| DS-03 | Dropship Lite V5.0 | Conforme ; ajout du type de marchandise par défaut |
| DS-04 | Dropship Pro Sender V5.0 | Conforme ; ajout de la productivité des confirmateurs ; motifs Live Rescue à aligner (AV-28) |
| DS-05 | Droppex Office V5.0 | Conforme ; ajout de l'alerte de plafond de caisse Office |
| DS-06 | Application Livreur V5.0 | Conforme ; ajout de la page publique de partage de position du destinataire |
| DS-07 | Admin Droppex Hub & Finance V5.0 | Paie corrigée (calcul dans Droppex OS) ; RH complétée ; marge nette et réception par sac à trancher (AV-30, AV-31) |
| DS-08 | Opérations Hub Central, Agences, Smart Dispatch & Double Débrief | Conforme ; ajout des statuts Pick-up, de la confirmation téléphonique après TNT2, de l'avarie livreur au débrief ; lot retour non remis à trancher (AV-29) |
| DS-09 | Flotte, Entretien, Amendes & Carburant (corrigé) | Conforme ; ajout des relevés de cartes carburant, des sinistres responsables, des factures fournisseurs (AV-33) |
| DS-10 | Module 5 SAV, Plaintes, Échanges, Annulations & Modifications | Conforme ; ajout de la note de satisfaction, du marquage « Prioritaire » et du gel du colis en cas d'avarie |

### Compléments apportés au cahier technique

| # | Complément | Source | Sections modifiées |
| --- | --- | --- | --- |
| 1 | Paie calculée dans Droppex OS (CNSS, IRPP, retenues, décompte sous-traitants) au lieu d'un logiciel externe | DS-07 M7 | 5, 7, 20 (AV-26) |
| 2 | RH : évaluations, enquêtes internes, tableaux de bord (turnover, absentéisme, masse salariale) | DS-07 M7 | 5, 7 |
| 3 | Statuts officiels du Pick-up (En attente d'affectation, Affecté, En cours de collecte, Ramassé, Échec) | DS-08 §2.1.1 | 7 |
| 4 | Mode de ramassage sur le colis (sous réserve de pointage quai / pointé contradictoirement) | DS-02 §3.1 | 7 |
| 5 | Confirmation téléphonique obligatoire après TNT2, bloquante pour la 3e sortie | DS-08 §8.1 | 5, 7, 8, 9 |
| 6 | Liste officielle des motifs d'échec et de refus | DS-06, DS-10 | 7 |
| 7 | Page publique de partage de position du destinataire | DS-06 §2.2 | 7, 8 |
| 8 | Avarie signalée par le magasinier au débrief (photo obligatoire) | DS-08 §7.1 | 7, 8 |
| 9 | Marquage « Prioritaire » au prochain Runsheet et gel du colis en cas d'avarie | DS-10 §2.2 | 7 |
| 10 | Note de satisfaction du marchand après clôture d'un ticket | DS-10 §7.3 | 7, 8 |
| 11 | Productivité des confirmateurs Pro | DS-04 §3.2 | 8, 13 |
| 12 | Relevés mensuels des cartes carburant | DS-09 §6.3 | 7, 8 |
| 13 | Sinistres responsables dans le score de conduite | DS-09 §7.2 | 7 |
| 14 | Factures et règlements des fournisseurs flotte, retenue à la source | DS-09 §1, §3.1 ; DS-01 | 7, 8, 20 |
| 15 | Candidatures d'affiliés depuis le site web | DS-07 M6 | 7, 8 |
| 16 | Alerte de plafond de caisse Office ; type de marchandise par défaut | DS-05 §2.1 ; DS-03 §4.2 | 7, 9 |

### Contradictions entre cahiers officiels (à trancher)

| Sujet | Cahiers en désaccord | Suivi |
| --- | --- | --- |
| Réception d'un sac : un scan global ou un bip par colis | DS-07 contre DS-02 et DS-08 | AV-31 |
| Motifs déclenchant le Live Rescue | DS-04 contre DS-06 | AV-28 |
| Live Rescue : modification du COD autorisée ou non | DS-04, DS-06, DS-10 contre l'annotation de DS-04 | OP-03 |
| Retrait en point relais avec COD | Annotations de DS-04 et DS-05 contre le texte de DS-05 | OP-04 |

### Demandes reçues hors cahiers fonctionnels (v1.1)

La validation de la v1.0 a demandé six compléments fonctionnels. Le contrôle avec les 10 cahiers montre qu'aucun n'y figure sous la forme demandée. Conformément à la règle de ce document (le métier vient des cahiers), ils ne sont **pas** ajoutés aux « Compléments apportés » ci-dessus, qui ne recensent que des fonctions présentes dans les cahiers.

| Demande | Constat dans les cahiers | Statut en v1.1 |
| --- | --- | --- |
| Module 8 : Droppex Wallet et cartes bancaires TND (KYC, cartes, retrait avec double authentification) | Absent des 10 cahiers ; écarté par la décision n° 10 de `docs/open-questions.md` (08/12/2026). Activité réglementée (établissement de paiement, agrément de la Banque centrale de Tunisie), hors du périmètre d'une plateforme logistique | **Non retenu.** Rien n'est préparé. S'il revient un jour, il sera un module isolé derrière `public/`, extractible dans son propre conteneur (section 6) |
| Compte de cantonnement des fonds des marchands | Les fonds des marchands sont déjà séparés de la trésorerie dans le grand livre (section 12) | **Déjà couvert** par le modèle ; question au comptable (AV-08) |
| Sous-module 7.9 : générateur de contrats et kits légaux RH (modèles par famille de poste, procurations, kit d'entrée, alerte J-15 de fin d'essai, non-concurrence, PV de passation, certificat de travail, STC) | Absent de DS-07 Module 7 (quatre parties) ; peut-être dans le cahier Iberis HR non fourni | **À spécifier** (AV-26). L'architecture l'accueille sans changement : module `hr`, modèles dans `platform/documents` et `templates/contract/` |
| Rotation des mots de passe tous les 60 jours | Absente des cahiers ; contraire à l'OWASP ASVS niveau 2 visé (section 11) | **Non retenu** en l'état ; repli possible (AV-36) |
| Validation des sous-comptes par le Directeur Commercial | DS-04 §10 : création libre par le gérant Pro ; DS-03 §9.2 : simple notification du Directeur Commercial lors du passage en Pro | **À spécifier** (AV-35) |
| Gestion des utilisateurs internes dans le menu RH | Les cahiers ne disent pas où se gère le compte du personnel | **Retenu** comme choix d'écran, sans nouvelle règle métier (sections 8, 10, 13 ; AV-39) |
| Essai Pro Sender de 7 jours, puis 30 DT par mois | DS-03 §9.2 : bouton « Essai / Abonnement » sans durée ni prix ; aucun abonnement dans DS-07 §3.1 | **À spécifier** (AV-34) |

### Point de méthode

Le cahier technique avait été rédigé à partir du Cahier unifié V5.0. Ce contrôle l'a comparé directement aux 10 cahiers sources. Un document cité par le Module 7 n'a pas été fourni : le « Cahier des Charges Fonctionnel - Iberis HR x Droppex ». Il doit l'être avant le développement de la paie (AV-26).

## 22. Résumé des changements de la version 1.1

La version 1.1 (08/12/2026) intègre les arbitrages du maître d'ouvrage et les recommandations techniques retenues après analyse de la validation de la v1.0. L'analyse complète, recommandation par recommandation, est dans [revue-recommandations-dat-v1.1.md](revue-recommandations-dat-v1.1.md). **Aucune fonctionnalité métier n'est ajoutée ni retirée.**

### Décisions du maître d'ouvrage intégrées

| Point | Décision | Sections modifiées |
| --- | --- | --- |
| AV-03 | Outils de correction : événement compensatoire avec motif obligatoire, droit Validation, jamais d'effacement | 7, 8, 12, 19, 20 |
| AV-06 | Changement d'opérateur par PIN personnel de 4 à 6 chiffres | 7, 8, 10, 13, 18, 20 |
| AV-17 | RET\_DEP = action menant à TNT1 ou TNT2 ; Livré Chq = LIVR + mode de paiement CHEQUE (colonne `payment_method`) | 7, 12, 20 |
| AV-21 | ENCR et sortie du dépôt seulement au scan du QR Code Maître par le livreur (nouvelle route `claim`, colonnes `claimed_at` et `claimed_by`) | 7, 8, 12, 14, 18, 19, 20 |
| AV-24 | 99,5 % de 06h00 à 22h00 ; PITR de 30 jours hors site ; base de secours obligatoire avant le déploiement national | 15, 16, 18, 20 |
| AV-27 | 500 utilisateurs internes, marchands et Offices en plus | 2, 20 |
| OP-19 | Forçage d'un livreur indisponible : élévation, motif tracé, notification à la RH | 5, 10, 20 |
| OP-06 (partiel) | « DOM ONP P » supprimé, taille TG, premiers codes Linehaul ; tarif TG et liste complète à fournir | 7, 18, 20 |

### Recommandations techniques intégrées

| Changement | Sections modifiées |
| --- | --- |
| Worker scindé en **worker critique** (événements, push livreur, règles horaires) et **worker lourd** (PDF, Excel, SMS, webhooks), même image, choix des files par `WORKER_QUEUES` | 1, 3, 6, 9, 16, 19 |
| **Garde-fous PostgreSQL** : `statement_timeout`, `lock_timeout` et `idle_in_transaction_session_timeout` par compte ; limite de connexions par compte et budget de connexions | 1, 7, 11, 15, 19 |
| **Accès « lecture des rapports »** distinct ; la base de secours sert de réplica en lecture pour la BI et les exports | 6, 15, 16 |
| **Interrupteurs de fonctionnalités** dans `settings`, par agence, pour les pilotes, avec leurs limites | 6, 7, 13 |
| **Hachage aveugle HMAC** du CIN (`cin_hash`) avec une clé distincte ; `rib_hash` seulement si AV-38 le demande | 7, 11 |
| Chromium conservé, mais avec une instance réutilisée et un PDF par lot ; sortie ZPL en option pour le quai (AV-16) | 4 |
| **Limites de mémoire, vérifications de santé** et arrêt volontaire des processus défaillants (Docker Compose ne relance pas un conteneur *unhealthy*) | 16 |
| Archivage des partitions anciennes et purge du GPS, une fois AV-12 tranché ; comparatif d'hébergement à fournir pour AV-13 | 2, 9, 16 |
| **Trois branches officielles** `develop`, `staging` et `production`, sans branche `main` (décision du 08/12/2026) : chacune liée à un environnement, sens des fusions imposé, image testée en pré-production réutilisée en production, chemin des corrections urgentes | 16, 17, 18 |
| **Protection des trois branches officielles** : contrôles bloquants déterministes (ESLint dont `import/no-cycle`, `ownership.json`, tests), `CODEOWNERS` sur les zones sensibles, migrations et règles ESLint ajoutées aux relectures renforcées | 6, 17 |
| Comptes du personnel créés depuis la fiche RH ; rôles attribués par l'Access Management | 8, 10, 13 |
| **Socle Flotte** (véhicules, statuts, carburant corrigé) et **indicateurs opérationnels de la Direction** avancés à l'étape 2 ; AV-01 et AV-25 déplacés à l'étape 2 | 18, 20 |
| AV-12 et AV-13 bloquent la mise en production, plus le code de l'étape 0 | 18, 20 |
| Quatre scénarios de non-régression ajoutés (prise en charge du Runsheet, isolation des workers, délais SQL, corrections) | 19 |

### Recommandations étudiées et non retenues

| Recommandation | Raison principale | Section |
| --- | --- | --- |
| PostGIS dès l'étape 0 | Aucun besoin actuel ; ajout possible par migration si AV-10 retient des contours de délégations | 4 |
| PgBouncer | Pas de manque de connexions (environ 80 sur 200) ; isolation obtenue par compte PostgreSQL | 4, 15 |
| ZPL ou pdf-lib à la place de Chromium | Charge tenue ; ZPL limité à certaines imprimantes, contraire à DS-04 | 4 |
| `architecture-check` comme contrôle bloquant de la CI | Non déterministe ; remplacé par ESLint et le test `ownership.json` | 17 |
| Module 8 Wallet et cartes TND | Absent des cahiers, écarté par la décision n° 10, activité réglementée | 21 |
| Rotation des mots de passe tous les 60 jours | Contraire à l'OWASP ASVS niveau 2 ; en attente de décision (AV-36) | 10, 20 |

### Demandes en attente de spécification

Sous-module 7.9 RH (AV-26), validation des sous-comptes (AV-35), essai Pro Sender payant (AV-34) : rien n'est construit avant que le maître d'ouvrage ait écrit leurs règles (section 21).

### Nouvelles ambiguïtés

AV-34 à AV-39 (section 20). Total : 60 points recensés, dont 7 décidés et 1 en partie (OP-06).
