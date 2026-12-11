# Module `geo` : référentiel géographique

Couche basse (DAT §5) : appelé par tous, n'appelle aucun autre module. Sources : DS-02 §2.1 (découpage territorial), DS-08 §5.1 (matrice des circuits), DAT §7 « geo », §8, §9.

## Tables (schéma PostgreSQL `geo`, `ownership.json`)

| Table               | Rôle                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `governorates`      | Les 24 gouvernorats : `code` en nom complet (`BEN_AROUS`, décision n° 44), sans code INS (décision n° 63) ; nom modifiable, code jamais (décision n° 64), `version`                                                                                                                                                                                                                                                                   |
| `delegations`       | **Délégations** (liste officielle Droppex, décision n° 42) : 323 délégations, chacune avec son circuit (`default_circuit_id`, **seul rattachement** : l'agence est celle du circuit, décision n° 65), centre (AV-10), `archived_at` ; **aucun délai** (il vient de la zone A/B/C du circuit, DS-02 §2.1, décision n° 65) ; nom modifiable, nom d’origine gardé dans `source_name` (décision n° 64) ; nom unique dans le gouvernorat ; index trigramme sur le nom |
| `localities`        | Localités et codes postaux : vides, usage non défini (question n° 34)                                                                                                                                                                                                                                                                                            |
| `branches`          | Hub et agences (`HUB`, `AGENCY`), archivables ; `code` en nom complet (`BOUZID`, décision n° 44)                                                                                                                                                                                                                                                            |
| `circuits`          | Circuits d'une agence, zone A/B/C (délai : DS-02 §2.1), archivables ; code unique par agence ; regroupent les délégations (DS-08 §5.1)                                                                                                                                                                                                                                                                                          |
| `circuit_open_days` | Jours de passage, jour ISO 1 (lundi) à 7                                                                                                                                                                                                                                                                                                                         |

## Routes (`/api/v1`) et droits

| Route                                                                                                                                           | Droit                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /geo/governorates`, `GET /geo/governorates/{code}/delegations`, `GET /geo/delegations?q=` (pg_trgm), `GET /branches`, `GET /branches/{id}` | connecté (DAT §8)                                            |
| `POST /branches`, `PATCH /branches/{id}`, `PATCH /geo/governorates/{code}` (nom), `PATCH /geo/delegations/{id}` (nom, centre) | `geo.referential` APPROVE (administrateur, DAT §8)           |
| `GET /circuits?branchId=`, `GET /circuits/{id}`, `GET /circuits/{id}/delegations`                                                                                                 | `ops.circuits` READ, périmètre agence                        |
| `POST /circuits`, `PATCH /circuits/{id}`, `PUT /circuits/{id}/open-days`, `PUT /circuits/{id}/delegations`, `PUT /geo/delegations/{id}/circuit` (décision n° 66)                                                                        | `ops.circuits` WRITE (Agent Dispatch « Création & Édition ») |
| `POST /circuits/{id}/archive`                                                                                                                   | `ops.circuits` APPROVE (Chef Dépôt « Complet »)              |

`ops.circuits` suit DS-08 §1 ligne 2.4 et §5.1 plutôt que le DAT §8 : décision n° 38. Hors périmètre : 404 (DAT §10). Écritures conditionnées par `version` (409 `VERSION_CONFLICT`), jamais de suppression (archivage : `POST /circuits/{id}/archive` répond 200 avec le circuit, c’est une action et non une création ; les créations répondent 201), filtre `governorateCode` de la recherche de délégations jusqu’à 40 caractères (comme `{code}`), audit `geo.branch.*`, `geo.circuit.*` (dont `geo.circuit.delegations_changed`), `geo.governorate.updated`, `geo.delegation.updated` dans la transaction. Nom déjà pris : 409 `DELEGATION_NAME_TAKEN` sous `name` ; `delivery`, `branchId` ou `defaultCircuitId` dans le `PATCH` d'une délégation : 400. `GET /geo/governorates` donne `delegationCount`, `GET /circuits` donne `delegationCount` (délégations non archivées).

**Délégations d'un circuit** (décision n° 65) : `PUT /circuits/{id}/delegations` `{ version, delegationIds }` remplace la liste entière (version du circuit montée, et celle de chaque délégation touchée) ; circuit archivé : 422 `CIRCUIT_ARCHIVED` ; délégation inconnue ou archivée : 422 `DELEGATION_NOT_FOUND` ; délégation d'un autre circuit du périmètre : déplacée ; d'un circuit d'une agence hors périmètre : 422 `DELEGATION_IN_FOREIGN_CIRCUIT`. Archiver un circuit détache ses délégations dans la même transaction. **Circuit choisi depuis la délégation** (décision n° 66) : `PUT /geo/delegations/{id}/circuit` `{ version, circuitId | null }` (version de la délégation), mêmes règles ; circuit inconnu ou hors périmètre : 422 `CIRCUIT_NOT_FOUND`, archivé : 422 `CIRCUIT_ARCHIVED`, erreurs sous `circuitId` ; les deux circuits changent de version (`bumpCircuitVersion`) ; audit `geo.delegation.circuit_changed`. `branchId` d'une délégation (lecture seule) = agence de son circuit non archivé, sinon `null` (`branchOfCircuit`, `domain/geo.ts`).

## Façade (`public/geo.facade.ts`)

`activeBranchesExist(ids)`, `getBranch(id)`, `resolveDelegation(id)` (gouvernorat, circuit, agence déduite du circuit, délégation archivée ou non ; le délai se lira sur la zone et les jours du circuit).

## Cache

Lectures du référentiel en Redis (`geo.cache_seconds`, DAT §9). Toute écriture incrémente la version du cache après la validation de la transaction.

## Pièges et questions ouvertes

- Codes de gouvernorat et d'agence : `toCode(nom)` (`domain/geo.ts`) et `READABLE_CODE` ; le seed refuse un code d'agence abrégé, l'API aussi (`POST /branches`). Les codes de circuit gardent leur format (`SOU-01`).

- Les lectures et la recherche excluent les délégations archivées. Points de la liste officielle à confirmer (délégations de l’Ariana rangées sous Tunis, « Hors zone ») : question n° 43.

- Délégation → agence : uniquement par le circuit (décision n° 65, question n° 32 close) ; une délégation sans circuit n'a pas d'agence.
- Blocage « zone C fermée » : règle de l'affectation d'un Runsheet (étape 1), pas de ce module ; ici on stocke seulement les jours.
- Jours des zones A et B, « Secteur » = circuit ? : question n° 35. Adresses et GPS des agences, circuits : question n° 36.
- Seed (tous les environnements) : `prisma/seed/geo/delegations.json` (24 gouvernorats et 323 délégations de la liste officielle corrigée, décision n° 42, sans délai ni dépôt depuis la décision n° 65) et `branches.json` (les 8 agences, Sousse en HUB, codes lisibles vérifiés par `checkBranchCodes`). Gouvernorats et délégations en création seule (décision n° 64) : le seed ne remet aucun nom, n’archive rien, retrouve une délégation par `source_name` et signale sans l’écraser un nom de la liste déjà pris ; une adresse d'agence saisie par l'administrateur n'est jamais remplacée. Aucun circuit livré : les délégations naissent sans circuit, à rattacher par Chef Dépôt et Dispatch depuis l'écran Circuits (question n° 36).
- `linehaul_routes` arrive à l'étape 2 (OP-06).
- Les commandes regroupent les actions par objet (`circuit.commands.ts`…) au lieu d'un fichier par action : actions simples, sans règle métier propre.
