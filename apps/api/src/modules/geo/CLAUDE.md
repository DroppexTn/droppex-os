# Module `geo` : référentiel géographique

Couche basse (DAT §5) : appelé par tous, n'appelle aucun autre module. Sources : DS-02 §2.1 (découpage territorial), DS-08 §5.1 (matrice des circuits), DAT §7 « geo », §8, §9.

## Tables (schéma PostgreSQL `geo`, `ownership.json`)

| Table | Rôle |
| --- | --- |
| `governorates` | Les 24 gouvernorats (code INS) |
| `delegations` | 264 délégations ; agence de rattachement, circuit principal par défaut, centre (lat/lng, AV-10) ; index trigramme sur le nom |
| `localities` | Localités et codes postaux : vides, usage non défini (question n° 34) |
| `branches` | Hub et agences (`HUB`, `AGENCY`), archivables |
| `circuits` | Circuits d'une agence, zone A/B/C, archivables ; code unique par agence |
| `circuit_open_days` | Jours de passage, jour ISO 1 (lundi) à 7 |

## Routes (`/api/v1`) et droits

| Route | Droit |
| --- | --- |
| `GET /geo/governorates`, `GET /geo/governorates/{code}/delegations`, `GET /geo/delegations?q=` (pg_trgm), `GET /branches`, `GET /branches/{id}` | connecté (DAT §8) |
| `POST /branches`, `PATCH /branches/{id}`, `PATCH /geo/delegations/{id}` | `geo.referential` APPROVE (administrateur, DAT §8) |
| `GET /circuits?branchId=`, `GET /circuits/{id}` | `ops.circuits` READ, périmètre agence |
| `POST /circuits`, `PATCH /circuits/{id}`, `PUT /circuits/{id}/open-days` | `ops.circuits` WRITE (Agent Dispatch « Création & Édition ») |
| `POST /circuits/{id}/archive` | `ops.circuits` APPROVE (Chef Dépôt « Complet ») |

`ops.circuits` suit DS-08 §1 ligne 2.4 et §5.1 plutôt que le DAT §8 : décision n° 38. Hors périmètre : 404 (DAT §10). Écritures conditionnées par `version` (409 `VERSION_CONFLICT`), jamais de suppression (archivage), audit `geo.branch.*`, `geo.circuit.*`, `geo.delegation.updated` dans la transaction.

## Façade (`public/geo.facade.ts`)

`activeBranchesExist(ids)`, `getBranch(id)`, `resolveDelegation(id)` (rattachement stocké, sans arbitrage).

## Cache

Lectures du référentiel en Redis (`geo.cache_seconds`, DAT §9). Toute écriture incrémente la version du cache après la validation de la transaction.

## Pièges et questions ouvertes

- Délégation → agence stockée deux fois (directement et via le circuit par défaut) : **aucune règle de cohérence** tant que la question n° 32 n'est pas tranchée.
- Blocage « zone C fermée » : règle de l'affectation d'un Runsheet (étape 1), pas de ce module ; ici on stocke seulement les jours.
- Jours des zones A et B, « Secteur » = circuit ? : question n° 35. Adresses et GPS des agences, circuits : question n° 36.
- Seed (tous les environnements) : `prisma/seed/geo/tunisia-divisions.json` (INS, **à relire**, décision n° 39) et `branches.json` (les 8 agences, Sousse en HUB, rattachement par gouvernorat, décision n° 40 ; contrôle que chaque gouvernorat a exactement une agence). Le seed ne remplace jamais une adresse ou un rattachement saisis par l’administrateur. Aucun circuit livré : à saisir par Chef Dépôt et Dispatch.
- `linehaul_routes` arrive à l'étape 2 (OP-06).
- Les commandes regroupent les actions par objet (`circuit.commands.ts`…) au lieu d'un fichier par action : actions simples, sans règle métier propre.
