# Module `accounts` : comptes clients (expéditeurs)

Comptes clients Lite et Pro, créés par le personnel Droppex dans Access Management (DS-07 §6.1), et leurs adresses de ramassage. Sources : DS-07 §6.1 et §3.1, DS-03 §1.1, DS-04 §10, DS-01 §4, DAT §5, §7 « accounts et crm », §10. Décisions : `docs/open-questions.md` n° 67, 68, 70 à 74 et 78 à 87.

**État : phase 4 (écrans du back-office).** Création d'un compte avec son adresse de ramassage et son propriétaire, fiche, liste, modification, images des pièces légales (CIN, patente / RNE), accès, statut, suppression douce ; écrans `/accounts` du back-office (voir `apps/backoffice/CLAUDE.md`). Les écrans du portail (phase 5) suivent.

## Tables (schéma PostgreSQL `accounts`, `ownership.json`)

| Table              | Rôle |
| ------------------ | ---- |
| `accounts`         | Compte client. `offer` LITE ou PRO, LITE par défaut (n° 72) ; `status` ACTIVE ou DISABLED (n° 79, les autres statuts attendent la question n° 77) ; agence, gouvernorat et délégation (`branch_id`, `governorate_id`, `delegation_id`, sans clé étrangère entre schémas) ; identité, contact, pièces légales, type fiscal (`INDIVIDUAL`, `COMPANY`), type client (`E_COMMERCE`, `B2B`, `C2C`), nature produit (texte libre facultatif, n° 74), mode de facturation (`DIRECT`, `MONTHLY`, `PREPAID`, DS-07 §3.1) ; taille de colis par défaut (`P`, `M`, `G`, `TG`), coût de livraison et coût de retour en millimes (`delivery_cost_millimes`, `return_cost_millimes`, `BIGINT`, n° 81) ; mode de reversement du COD (`CASH` ou `BANK_TRANSFER`, n° 82) ; CIN et RIB en clair (n° 80) ; liens de réseaux sociaux (`social_links`, tableau JSON de `{ network, url }`, vide par défaut, n° 83 ; `network` choisi dans `SOCIAL_NETWORKS` : `FACEBOOK`, `INSTAGRAM`, `TIKTOK`, `WHATSAPP`, `YOUTUBE`, `SNAPCHAT`, `X`, `TELEGRAM`, `WEBSITE`, `OTHER`, n° 92) ; note en texte libre facultatif (`note`, n° 84) ; `version` (verrou optimiste) ; `deleted_at` (suppression douce, n° 67) |
| `account_documents` | Image ou PDF d'une pièce jointe : catégorie `kind` (`CIN`, `PATENTE_RNE`, n° 88 ; `RIB`, n° 91), `file_id` (fichier de `platform.files`, unique, sans clé étrangère entre schémas), `created_by`, `deleted_at` |
| `pickup_addresses` | Adresse de ramassage d'un compte (clé étrangère vers `accounts`) : libellé, adresse, délégation, coordonnées ; `version`, `deleted_at`. Une seule en Lite (DS-03 §1.1), plusieurs en Pro (DS-04 §10, étape 5) ; obligatoire à la création (n° 87) |

**Champs obligatoires** (n° 78) : agence, nom du propriétaire, nom commercial, gouvernorat, délégation, adresse, téléphone 1, e-mail, type fiscal, type client, mode de facturation, offre, taille de colis par défaut, coût de livraison, coût de retour, mode de reversement (`NOT NULL`). Facultatifs : raison sociale, téléphone 2, code postal (question n° 34), patente, nature produit, RIB (étape 3), liens de réseaux sociaux, note.

**Pièces légales** (n° 73 et 74), contrôlées par le serveur et, en défense, par deux contraintes `CHECK` (migrations `20261214103056_accounts_init` et `20261214104630_accounts_plain_identity_costs`) :

- `accounts_individual_identity_check` : personne physique ⇒ `cin` et `birth_date` remplis ;
- `accounts_company_identity_check` : personne morale ⇒ `rne` rempli.

Autres contraintes : `accounts_costs_check` (coûts positifs ou nuls, n° 81) et `accounts_social_links_check` (`social_links` toujours un tableau JSON, n° 83 ; migration `20261214105215_accounts_social_links_json`).

**CIN et RIB en clair** (décision n° 80, écart au DAT §7 et §11) : colonnes `cin` et `rib` en texte, sans chiffrement ni empreinte. Index simple sur `cin`, non unique tant qu'AV-37 n'est pas tranché. Ces valeurs ne vont **jamais** dans les journaux ni dans l'audit. `rib` reste vide jusqu'à l'étape 3 (Settings du marchand) ; il ne sert qu'en virement (`payout_method = BANK_TRANSFER`).

## Routes (`/api/v1`) et droits (fonction `accounts`, décisions n° 71 et 86)

Contrôleur `api/accounts.controller.ts`, schémas `api/accounts.schemas.ts`, actions `application/account.commands.ts`, lectures `application/account.queries.ts`, base `infrastructure/accounts.repository.ts`, règles `domain/account-rules.ts` (pures, testées).

| Route | Droit |
| ----- | ----- |
| `GET /accounts` (les plus récents d'abord ; filtres `q` (nom commercial, propriétaire, e-mail, téléphone 1, CIN), `branchId`, `offer`, `status` ; curseur `limit`, `cursor` → `nextCursor`), `GET /accounts/{id}` | `accounts:READ` |
| `GET /accounts/defaults` (valeurs proposées à la création : `branchCode` de l’agence par défaut si elle est active et dans le périmètre, sinon `null`, coûts de livraison et de retour ; paramètres `accounts.default_branch_code` = `SOUSSE`, `accounts.default_delivery_cost_millimes` = 8 000, `accounts.default_return_cost_millimes` = 3 000, n° 92), `POST /accounts` (201, `{ account, password }`), `PATCH /accounts/{id}`, `PUT /accounts/{id}/pickup-address`, `POST /accounts/{id}/credentials` | `accounts:WRITE` (Commercial) |
| `POST /accounts/files` (multipart, champ `file`, 201 `{ fileId, mime, size }`), `POST /accounts/{id}/documents`, `DELETE /accounts/{id}/documents/{documentId}?version=` (204) | `accounts:WRITE` |
| `GET /accounts/{id}/documents/{documentId}/content` (octets du fichier) | `accounts:READ` |
| `POST /accounts/{id}/disable`, `POST /accounts/{id}/enable`, `DELETE /accounts/{id}?version=` (204) | `accounts:APPROVE` (Directeur Commercial, Super Admin) |

Chaque adresse de ramassage de la fiche porte aussi `governorateId`, lu par `GeoFacade.resolveDelegation` (`application/account-view.ts`) : le back-office en a besoin pour présélectionner le gouvernorat, aucune route ne cherchant une délégation par son identifiant.

Les autres rôles n'ont aucun accès. **Périmètre** (décision n° 85, provisoire, question n° 76) : le Commercial (`MULTI_BRANCH`) voit et crée les comptes de ses agences ; le Directeur Commercial et le Super Admin (`GLOBAL`), tous. Hors périmètre : 404. Toute écriture porte la `version` lue (409 `VERSION_CONFLICT`).

## Règles des actions

- **Une action = une transaction** (règle d'or n° 3) ; les façades `identity` rejoignent la transaction de l'appelant (`@Transactional()`, nestjs-cls). Droits relus et sessions coupées **après** le commit (`IdentityFacade.applyAccessChange`).
- **Création** (`POST /accounts`) : agence du périmètre (`assertBranchInScope`) et active (`GeoFacade.activeBranchesExist`, verrou partagé contre sa suppression, décision n° 68 ; sinon `422 BRANCH_NOT_FOUND`) ; délégation de la liste officielle (`422 DELEGATION_NOT_FOUND`, sous `delegationId` ou `pickupAddress.delegationId`) et du gouvernorat choisi (`422 ACCOUNT_DELEGATION_MISMATCH`) ; pièces légales (`legalIdentityProblems`) : personne physique = CIN (`ACCOUNT_CIN_REQUIRED`), date de naissance (`ACCOUNT_BIRTH_DATE_REQUIRED`) et **18 ans révolus** à la date du jour à Tunis (`businessDate` de `core/clock`, `ACCOUNT_UNDERAGE`) ; personne morale = RNE (`ACCOUNT_RNE_REQUIRED`), tous en 422 avec `errors[]`. Puis le compte et **son adresse de ramassage obligatoire** (décision n° 87), l'audit, et **en dernier** le propriétaire par `IdentityFacade.createAccountOwner` : utilisateur `MERCHANT`, rôle `MARCHAND_LITE` (Lite, par défaut, n° 72) ou `PRO_GERANT` (Pro), périmètre `ACCOUNT`, 2FA désactivée ; e-mail et téléphone 1 du compte = identifiants de connexion (déjà pris : `409 USER_IDENTIFIER_TAKEN`, `errors[]` sous `email` ou `phone1`).
- **Accès** (décision n° 70) : mot de passe provisoire généré par le serveur ; `EMAIL` envoie l'e-mail des accès dans la transaction, en dernier, avec le lien `PORTAL_URL/login` (un échec annule tout : `503 CREDENTIALS_EMAIL_FAILED`) ; `COPY` renvoie `password` une seule fois (`Cache-Control: no-store`). Pas de changement de mot de passe forcé à la première connexion pour l'instant. `POST /accounts/{id}/credentials` : nouveau mot de passe, sessions du propriétaire coupées.
- **Modification** (`PATCH`) : tous les champs de la fiche sauf l'offre (passage en Pro : AV-34) ; seuls les champs réellement changés sont écrits ; agence et délégation revérifiées si elles changent ; pièces légales revérifiées sur les valeurs fusionnées ; nouvel e-mail ou téléphone 1 = identifiants du propriétaire changés dans la même transaction (`updateAccountOwnerIdentifiers`).
- **Adresse de ramassage** (`PUT …/pickup-address`) : remplace l'adresse (l'ancienne reçoit `deleted_at`) et monte la version du compte. Une seule adresse en Lite (DS-03 §1.1) ; plusieurs adresses en Pro (DS-04 §10) arriveront avec l'étape 5 (`pickupAddressLimit` prêt dans le domaine).
- **Images des pièces légales** (décisions n° 88 et 89 ; table `account_documents`, fichiers dans `platform.files` par `FilesService` de `core/files`) : catégories `CIN` et `PATENTE_RNE` ; JPEG, PNG, WebP ou PDF, `accounts.document_max_bytes` (20 Mo) par fichier, 25 Mo au plus (`UPLOAD_HARD_LIMIT_BYTES`), `accounts.documents_per_kind_max` (5) par catégorie.
  - Parcours : `POST /accounts/files` envoie un fichier (vrai type lu dans les octets, `415 FILE_TYPE_NOT_ALLOWED` ; trop lourd `413 FILE_TOO_LARGE` ; image réencodée sans métadonnées) ; le fichier reste libre jusqu'à ce que `POST /accounts` (champ `documents: [{ kind, fileId }]`, obligatoire) ou `POST /accounts/{id}/documents` le cite. Un fichier inconnu, d'un autre auteur ou déjà rattaché : `422 FILE_NOT_FOUND` (`errors[].path` = `documents.{i}.fileId`). Fichiers jamais rattachés retirés chaque nuit par le worker.
  - Règles (`documentProblems`) : au moins une image `CIN` pour une personne physique, une image `PATENTE_RNE` pour une personne morale (`422 ACCOUNT_DOCUMENT_REQUIRED`, chemin `documents.CIN` ou `documents.PATENTE_RNE`) ; plus de 5 par catégorie : `422 ACCOUNT_DOCUMENT_LIMIT`. Vérifiées à la création, à l'ajout, au retrait (la dernière image exigée ne se retire pas) et au `PATCH` qui change le type fiscal (ajouter d'abord les images du nouveau type).
  - Fiche : `documents: [{ id, kind, mime, size, createdAt }]`. Contenu par `GET …/content` : `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, PDF en pièce jointe. Ajout et retrait montent la version du compte ; retrait et suppression du compte : suppression douce des lignes (et du fichier au retrait).
- **Statut** (décision n° 79) : `disable` coupe le compte et tous ses utilisateurs (sessions révoquées) ; `enable` les réactive ; même statut = rien à faire.
- **Suppression** (décision n° 67) : `deleted_at` sur le compte et ses adresses, utilisateurs du compte supprimés (e-mail et téléphone libérés, sessions coupées) ; toutes les lectures filtrent `deletedAt: null`.
- **Audit** : `accounts.account.created`, `updated` (noms des champs changés ; valeurs seulement pour agence, gouvernorat, délégation, types, coûts, mode de reversement), `disabled`, `enabled`, `deleted`, `accounts.pickup_address.replaced`, `accounts.document.added`, `accounts.document.removed` (catégorie et identifiants seulement ; `created` porte le nombre d'images par catégorie) ; côté `identity` : `identity.user.created`, `updated`, `credentials_issued`, `disabled`, `enabled`, `deleted`. **Jamais** de CIN, RIB, téléphone, e-mail ni mot de passe.

## Ports fournis

`BRANCH_CLIENT_ACCOUNT_USAGE` (`core/scope/branch-usage.ts`), fourni par `AccountsPortsModule` (global) : `geo` compte les comptes clients d'une agence avant de la supprimer (`422 BRANCH_IN_USE`, raison `BRANCH_HAS_CLIENT_ACCOUNTS`, décision n° 68) sans importer `accounts`.

## Écarts au DAT §7

- `pickup_addresses` sans `branch_id` : l'agence d'une adresse est celle du circuit de sa délégation (décision n° 65), lue par la façade `geo`.
- `accounts.status` limité à ACTIVE et DISABLED (n° 79).
- Colonnes `accounts.birth_date` et `accounts.product_nature` ajoutées (OP-07, n° 74).
- CIN et RIB en clair (`cin`, `rib`) au lieu de `cin_enc`, `cin_hash`, `rib_enc` (n° 80, aussi écart au §11).
- **RIB** (n° 91, migration `20261214160000_accounts_rib`) : `rib` lu sur la fiche (`accounts` READ) et saisi à la création ou par `PATCH` (`accounts` Édition) ; 20 chiffres (`CHECK accounts_rib_format_check`) et clé vérifiée par le domaine (`isValidRib` : le nombre est divisible par 97) ; **obligatoire en virement** (`422 ACCOUNT_RIB_REQUIRED`, clé fausse `422 ACCOUNT_RIB_INVALID`, chemin `rib`), avec au moins une pièce `RIB` (`documentProblems(fiscalType, payoutMethod, …)`, `requiredDocuments`) ; passer en espèces vide `rib` (pièces gardées) ; passer en virement demande une pièce `RIB` déjà jointe ; la dernière pièce `RIB` d'un compte en virement ne se retire pas. Audit : nom du champ seul. Restent ouverts : AV-38 (même RIB sur plusieurs marchands) et la saisie par le client sur le portail (DS-03 §10).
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

## Dépendances (DAT §5)

`accounts` appelle les façades `geo` (`geo/public/geo-public.module.js` : agence active, délégation et gouvernorat) et `identity` (`identity/public/identity-public.module.js` : propriétaire, accès, statut et suppression des utilisateurs du compte). Jamais l'inverse : `identity` ne connaît que l'`accountId` ; si `identity` doit un jour vérifier un compte, ce sera par un port inversé, comme `BRANCH_CLIENT_ACCOUNT_USAGE` pour `geo`.

## Tests

- Unitaires : `domain/account-rules.spec.ts` (âge révolu, 29 février, pièces légales, limite Lite, images exigées et limite par catégorie).
- Intégration des images (n° 88, 89) : envoi réencodé, faux fichier 415, sans fichier 400, image exigée, fichier d'un autre ou déjà rattaché, téléchargement et en-têtes, hors périmètre 404, ajout et retrait, dernière image, 6 images, changement de type fiscal. Outils : `uploadDocument`, `testImage`, `fileForm` ; `call` envoie un `FormData` tel quel.
- Intégration : `test/accounts.int-spec.ts` (création complète, Pro, e-mail avec le lien du portail, e-mail en panne sans trace, identifiant pris sous `phone1`, pièces légales, délégation d'un autre gouvernorat, périmètre du Commercial, audit sans donnée personnelle, curseur, modification des identifiants, 409, adresse remplacée, nouveaux accès, statut, suppression et identifiants libérés, garde de suppression d'une agence) et `test/permissions-matrix.int-spec.ts` (chaque route × chaque rôle livré). Outils : `accountBody`, `freshIdentifiers` (`test/helpers.ts`).
- `ownership.spec.ts` et `soft-delete.spec.ts` couvrent le module. `resetData` vide `accounts.account_documents`, `accounts.pickup_addresses`, `accounts.accounts` et `platform.files`.
