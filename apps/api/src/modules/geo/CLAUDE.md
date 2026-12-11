# Module `geo` : référentiel géographique

Couche basse (DAT §5) : appelé par tous, n'appelle aucun autre module. Sources : DS-02 §2.1 (découpage territorial), DS-08 §5.1 (matrice des circuits), DAT §7 « geo », §8, §9.

## Tables (schéma PostgreSQL `geo`, `ownership.json`)

| Table               | Rôle                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `governorates`      | Les 24 gouvernorats : `code` en nom complet (`BEN_AROUS`, décision n° 44), sans code INS (décision n° 63) ; nom modifiable, code jamais (décision n° 64), `version`                                                                                                                                                                                                                                                                   |
| `delegations`       | **Zones de livraison** (liste officielle Droppex, décision n° 42 ; nom technique gardé) : 323 zones, chacune avec dépôt (`branch_id`), délai structuré (`delivery_delay_kind` HOURS / WEEKLY / OUT_OF_ZONE / UNDEFINED, heures min-max, passages par semaine, libellé d'origine), circuit par défaut, centre (AV-10), `archived_at` ; nom et délai modifiables, nom d’origine gardé dans `source_name` (décision n° 64) ; nom unique dans le gouvernorat ; index trigramme sur le nom |
| `localities`        | Localités et codes postaux : vides, usage non défini (question n° 34)                                                                                                                                                                                                                                                                                            |
| `branches`          | Hub et agences (`HUB`, `AGENCY`), archivables ; `code` en nom complet (`BOUZID`, décision n° 44)                                                                                                                                                                                                                                                            |
| `circuits`          | Circuits d'une agence, zone A/B/C, archivables ; code unique par agence                                                                                                                                                                                                                                                                                          |
| `circuit_open_days` | Jours de passage, jour ISO 1 (lundi) à 7                                                                                                                                                                                                                                                                                                                         |

## Routes (`/api/v1`) et droits

| Route                                                                                                                                           | Droit                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `GET /geo/governorates`, `GET /geo/governorates/{code}/delegations`, `GET /geo/delegations?q=` (pg_trgm), `GET /branches`, `GET /branches/{id}` | connecté (DAT §8)                                            |
| `POST /branches`, `PATCH /branches/{id}`, `PATCH /geo/governorates/{code}` (nom), `PATCH /geo/delegations/{id}` (nom, délai, agence, circuit, centre) | `geo.referential` APPROVE (administrateur, DAT §8)           |
| `GET /circuits?branchId=`, `GET /circuits/{id}`                                                                                                 | `ops.circuits` READ, périmètre agence                        |
| `POST /circuits`, `PATCH /circuits/{id}`, `PUT /circuits/{id}/open-days`                                                                        | `ops.circuits` WRITE (Agent Dispatch « Création & Édition ») |
| `POST /circuits/{id}/archive`                                                                                                                   | `ops.circuits` APPROVE (Chef Dépôt « Complet »)              |

`ops.circuits` suit DS-08 §1 ligne 2.4 et §5.1 plutôt que le DAT §8 : décision n° 38. Hors périmètre : 404 (DAT §10). Écritures conditionnées par `version` (409 `VERSION_CONFLICT`), jamais de suppression (archivage : `POST /circuits/{id}/archive` répond 200 avec le circuit, c’est une action et non une création ; les créations répondent 201), filtre `governorateCode` de la recherche de zones jusqu’à 40 caractères (comme `{code}`), audit `geo.branch.*`, `geo.circuit.*`, `geo.governorate.updated`, `geo.delegation.updated` dans la transaction. Délai saisi (`DelayInputSchema`, union sur `kind`) traduit en colonnes par `delayFromInput` (`domain/delivery-delay.ts`), libellé effacé ; nom déjà pris : 409 `DELEGATION_NAME_TAKEN` sous `name`. `GET /geo/governorates` donne `zoneCount` (zones non archivées).

## Façade (`public/geo.facade.ts`)

`activeBranchesExist(ids)`, `getBranch(id)`, `resolveDelegation(id)` (rattachement stocké sans arbitrage, délai de livraison, zone archivée ou non).

## Cache

Lectures du référentiel en Redis (`geo.cache_seconds`, DAT §9). Toute écriture incrémente la version du cache après la validation de la transaction.

## Pièges et questions ouvertes

- Codes de gouvernorat et d'agence : `toCode(nom)` (`domain/geo.ts`) et `READABLE_CODE` ; le seed refuse un code d'agence abrégé, l'API aussi (`POST /branches`). Les codes de circuit gardent leur format (`SOU-01`).

- Les lectures et la recherche excluent les zones archivées. Points de la liste officielle à confirmer (zones de l’Ariana rangées sous Tunis, « Hors zone », délais en fourchette, jours des passages hebdomadaires) : question n° 43.

- Délégation → agence stockée deux fois (directement et via le circuit par défaut) : **aucune règle de cohérence** tant que la question n° 32 n'est pas tranchée.
- Blocage « zone C fermée » : règle de l'affectation d'un Runsheet (étape 1), pas de ce module ; ici on stocke seulement les jours.
- Jours des zones A et B, « Secteur » = circuit ? : question n° 35. Adresses et GPS des agences, circuits : question n° 36.
- Seed (tous les environnements) : `prisma/seed/geo/delivery-zones.json` (liste officielle corrigée `docs/livraison-ste-corrige-format-original (1).xlsx`, décision n° 42 ; reprise telle quelle) et `branches.json` (les 8 agences, Sousse en HUB, rattachement par gouvernorat, décision n° 40). Contrôles : chaque gouvernorat a exactement une agence, égale au dépôt du fichier ; chaque délai est reconnu par `domain/delivery-delay.ts` `parseDelay` (sinon le seed échoue). Gouvernorats et zones en création seule (décision n° 64) : le seed ne remet ni nom ni délai, n’archive plus rien, retrouve une zone par `source_name` et signale sans l’écraser un nom de la liste déjà pris ; une adresse d'agence ou un rattachement saisis par l'administrateur ne sont jamais remplacés. Aucun circuit livré : à saisir par Chef Dépôt et Dispatch.
- `linehaul_routes` arrive à l'étape 2 (OP-06).
- Les commandes regroupent les actions par objet (`circuit.commands.ts`…) au lieu d'un fichier par action : actions simples, sans règle métier propre.
