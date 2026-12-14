# Module `accounts` : comptes clients (expéditeurs)

Comptes clients Lite et Pro, créés par le personnel Droppex dans Access Management (DS-07 §6.1), et leurs adresses de ramassage. Sources : DS-07 §6.1 et §3.1, DS-03 §1.1, DS-04 §10, DS-01 §4, DAT §5, §7 « accounts et crm », §10. Décisions : `docs/open-questions.md` n° 70 à 74 et 78 à 84.

**État : phase 1 (modèle de données seul).** Aucune route, aucune action, aucune façade : `accounts.module.ts` est vide et branché dans `ApiModule`. La création (phase 2), l'API (phase 3) et les écrans (phases 4 et 5) suivent.

## Tables (schéma PostgreSQL `accounts`, `ownership.json`)

| Table              | Rôle |
| ------------------ | ---- |
| `accounts`         | Compte client. `offer` LITE ou PRO, LITE par défaut (n° 72) ; `status` ACTIVE ou DISABLED (n° 79, les autres statuts attendent la question n° 77) ; agence, gouvernorat et délégation (`branch_id`, `governorate_id`, `delegation_id`, sans clé étrangère entre schémas) ; identité, contact, pièces légales, type fiscal (`INDIVIDUAL`, `COMPANY`), type client (`E_COMMERCE`, `B2B`, `C2C`), nature produit (texte libre facultatif, n° 74), mode de facturation (`DIRECT`, `MONTHLY`, `PREPAID`, DS-07 §3.1) ; taille de colis par défaut (`P`, `M`, `G`, `TG`), coût de livraison et coût de retour en millimes (`delivery_cost_millimes`, `return_cost_millimes`, `BIGINT`, n° 81) ; mode de reversement du COD (`CASH` ou `BANK_TRANSFER`, n° 82) ; CIN et RIB en clair (n° 80) ; liens de réseaux sociaux en liste libre (`social_links`, tableau JSON de `{ network, url }`, vide par défaut, n° 83) ; note en texte libre facultatif (`note`, n° 84) ; `version` (verrou optimiste) ; `deleted_at` (suppression douce, n° 67) |
| `pickup_addresses` | Adresse de ramassage d'un compte (clé étrangère vers `accounts`) : libellé, adresse, délégation, coordonnées ; `version`, `deleted_at`. Une seule en Lite (DS-03 §1.1), plusieurs en Pro (DS-04 §10) : à contrôler par l'action de la phase 2 |

**Champs obligatoires** (n° 78) : agence, nom du propriétaire, nom commercial, gouvernorat, délégation, adresse, téléphone 1, e-mail, type fiscal, type client, mode de facturation, offre, taille de colis par défaut, coût de livraison, coût de retour, mode de reversement (`NOT NULL`). Facultatifs : raison sociale, téléphone 2, code postal (question n° 34), patente, nature produit, RIB (étape 3), liens de réseaux sociaux, note.

**Pièces légales** (n° 73 et 74), contrôlées par le serveur et, en défense, par deux contraintes `CHECK` (migrations `20261214103056_accounts_init` et `20261214104630_accounts_plain_identity_costs`) :

- `accounts_individual_identity_check` : personne physique ⇒ `cin` et `birth_date` remplis ;
- `accounts_company_identity_check` : personne morale ⇒ `rne` rempli.

Autres contraintes : `accounts_costs_check` (coûts positifs ou nuls, n° 81) et `accounts_social_links_check` (`social_links` toujours un tableau JSON, n° 83 ; migration `20261214105215_accounts_social_links_json`).

**CIN et RIB en clair** (décision n° 80, écart au DAT §7 et §11) : colonnes `cin` et `rib` en texte, sans chiffrement ni empreinte. Index simple sur `cin`, non unique tant qu'AV-37 n'est pas tranché. Ces valeurs ne vont **jamais** dans les journaux ni dans l'audit. `rib` reste vide jusqu'à l'étape 3 (Settings du marchand) ; il ne sert qu'en virement (`payout_method = BANK_TRANSFER`).

## Écarts au DAT §7

- `pickup_addresses` sans `branch_id` : l'agence d'une adresse est celle du circuit de sa délégation (décision n° 65), lue par la façade `geo`.
- `accounts.status` limité à ACTIVE et DISABLED (n° 79).
- Colonnes `accounts.birth_date` et `accounts.product_nature` ajoutées (OP-07, n° 74).
- CIN et RIB en clair (`cin`, `rib`) au lieu de `cin_enc`, `cin_hash`, `rib_enc` (n° 80, aussi écart au §11).
- Pas de table `tariffs` : taille par défaut et deux coûts sur le compte (n° 81).
- Colonnes `payout_method` (n° 82), `social_links` (JSON, n° 83) et `note` (n° 84) ajoutées.

## Pas encore, et pourquoi

| Élément | Attend |
| ------- | ------ |
| Type client A/B/C | Question n° 75 (sens et effet ; lien possible avec OP-02) |
| Commercial responsable du compte | Question n° 76 (périmètre « portefeuille ») |
| `prepaid_balance` (Pack prépayé) | Étape 3, AV-19 |
| `trial_ends_at` (essai Pro) | AV-34 |
| Inactivité RG-LITE-15J | Étape 5 (`identity.users.last_login_at` existe déjà) |
| `sub_accounts`, `catalogue_items` | Étape 5 |
| `prospects`, `contracts` (CRM, contrat PDF) | Étape 6 |

## Dépendances prévues (DAT §5)

`accounts` appellera les façades `geo` (agence, gouvernorat, délégation et circuit valides) et `identity` (création du propriétaire `MERCHANT`, rôle `MARCHAND_LITE` ou `PRO_GERANT`, périmètre `ACCOUNT`, accès par e-mail ou copie comme la décision n° 61, n° 70). Jamais l'inverse : si `identity` doit vérifier qu'un compte existe, ce sera par un port inversé, comme `BRANCH_ACCOUNT_USAGE`. Droit de création : Commercial, Directeur Commercial et Super Admin, par une fonction distincte de `access` (n° 71). La garde `BRANCH_IN_USE` (décision n° 68) devra aussi compter les comptes clients d'une agence.

## Tests

`ownership.spec.ts` et `soft-delete.spec.ts` couvrent le module. `test/helpers.ts` (`resetData`) vide `accounts.pickup_addresses` et `accounts.accounts`.
