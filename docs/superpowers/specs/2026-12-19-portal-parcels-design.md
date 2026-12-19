# Portail : « Créer colis » et « Gestion des colis » (lot 1)

## Contexte

Le portail des clients n'a encore qu'une coquille (connexion, tableau de bord « bientôt disponible », Mon compte, Mes boutiques, Mon équipe). Aucun colis n'existe côté serveur : pas de module `shipments`, pas de tables `parcels`, pas de machine à états, pas de service PDF. Le maître d'ouvrage veut les deux premiers écrans métier du marchand : **Créer colis** (DS-03 §4, DS-04 §4) et **Gestion des colis** (DS-03 §5).

Ce travail ouvre l'étape 1 du DAT §18 alors que l'étape 0 n'est pas terminée. Les points du DAT §20 qui le bloquaient sont tranchés dans le cadrage du 19/12/2026 (voir Phase 0).

**Lot 1 (ce plan)** :
- le module `shipments` : tables, machine à états (création en EXCR), journal `parcel_events` ;
- la création, la modification et la suppression d'un colis en EXCR ;
- la liste et la fiche avec sa frise ;
- le Smart Paste et l'auto-complétion par téléphone ;
- les champs Pro et les droits de l'équipe Pro.

**Lot 2 (plus tard)** : le service PDF (Chromium et bwip-js), les bordereaux A4, la demande de Pick-up (manifeste L…, passage en END, module `pickup`), avec OP-09 et AV-16.

## Choix validés le 19/12/2026 (cadrage)

| Sujet | Choix |
| --- | --- |
| Périmètre | Création et liste EXCR (modifier, supprimer), fiche avec frise. Ni PDF ni Pick-up |
| Services | **Livraison** et **Livraison + échange**. « Récupération » est visible mais désactivée (AV-18 ouvert) |
| Échange E… (AV-05) | Objet à part, `exchange_items`. Statut initial `PENDING` (« À récupérer »). Les statuts de DS-03 §5.2 sont déclarés, posés seulement à l'étape 2 |
| Types de marchandise (OP-14) | Liste de DS-03 §4.2 dans une table de référence : Cosmétique, Textile, Article maison, Article bébé, Électronique, Accessoires, Autre. La liste Office viendra avec DS-05 |
| Tailles et frais (OP-06, OP-15) | Le marchand choisit P, M ou G. TG est réservé à la rectification au quai. Frais = coût de livraison du compte + supplément Moyen ou Grand (décision n° 99), considérés **TTC** ; le détail HT et TVA vient sur la facture. Le tarif TG reste ouvert |
| Aides à la saisie | Auto-complétion par téléphone (colis du compte seulement, sans Trust Score), Smart Paste, « Enregistrer et créer un autre » |
| Pro (avancé de l'étape 5) | Choix de la boutique, Order ID / SKU, ouverture autorisée, fragile, créneau ; droits DS-04 §3.1 ligne 3 |

## Phase 0 : documentation (avant le code)

`docs/open-questions.md`, décisions n° 110 à 114 (date du 19/12/2026) :
- **110** : périmètre du lot 1 ;
- **111** : OP-14 ;
- **112** : OP-15 tranché (TTC côté marchand), plus « TG non proposé au marchand » ; la question n° 25 ne garde que le tarif TG ;
- **113** : AV-05 ;
- **114** : les fonctions Pro avancées et leurs droits.

Nouvelles questions **Normales** :
- **a.** Une délégation de destination sans circuit (donc sans agence, décision n° 65) : faut-il refuser la création ? En attendant, le colis est accepté avec `dest_branch_id` nul, et la réponse arrive avec `pickup` et `hub`.
- **b.** Le type de marchandise par défaut (DS-03 §4.2 « liste par défaut », colonne `accounts.default_goods_type` du DAT) : qui le règle, et où ? Il n'est pas fait dans ce lot.

Je copie aussi ce plan, une fois validé, dans `docs/superpowers/specs/2026-12-19-portal-parcels-design.md`.

## Phase 1 : serveur, module `apps/api/src/modules/shipments/`

Même forme que `accounts` : `api/`, `application/`, `domain/`, `infrastructure/`, `public/`, `ownership.json`, `CLAUDE.md`, `shipments-events.module.ts`.

### Schéma : `apps/api/prisma/schema/shipments.prisma`, schéma PostgreSQL `shipments`

**`parcels`** (DAT §7, colonnes utiles dès maintenant ; les autres viendront avec leurs étapes) :
- identification : `id` (UUID v7), `ref` (S + 10 chiffres, unique) ;
- rattachement : `account_id`, `sub_account_id?`, `created_by` ;
- destinataire : `recipient_name`, `phone1`, `phone2?`, `governorate_id`, `delegation_id`, `address_note` ;
- montants : `cod_millimes` (BIGINT ≥ 0), `delivery_fee_millimes` ;
- options : `size_declared` (enum P, M, G, TG ; TG refusé par le domaine à la création), `insurance` (booléen), `insurance_fee_millimes?` ;
- service et contenu : `service` (DELIVERY, DELIVERY_EXCHANGE, PICKUP_RETURN), `cartons_count` (CHECK 1 à 10), `goods_type_id`, `remark?` ;
- champs Pro : `order_id?`, `opening_allowed?`, `fragile`, `time_slot?` (MORNING, AFTERNOON) ;
- `delivery_mode` (HOME par défaut) ;
- état : `state` (enum de tous les états de DS-01 §1), `state_at` ;
- agences : `origin_branch_id?`, `dest_branch_id?` ;
- techniques : `version`, `deleted_at`, `created_at`, `updated_at`.

Index : `(account_id, state, created_at)` (DAT §7) et `(account_id, phone1)` pour l'auto-complétion.

**Autres tables** :
- **`cartons`** : `index`, `total`, `ref` (S…-n/N), unique `(parcel_id, index)`, créés avec le colis.
- **`exchange_items`** : `ref` (E + les mêmes 10 chiffres que le S…, DS-01 §2), `description` obligatoire (DS-04 §4.1.5), `status` (enum PENDING, COLLECTED, AT_DEPOT, RETURN_TRANSIT, RECEIVED ; seul PENDING est posé), `parcel_id` unique.
- **`parcel_events`** : `from_state?`, `to_state`, `event_type` (CREATED, UPDATED, DELETED ; CORRECTION plus tard), `reason?`, `data` (JSON sans donnée personnelle), `occurred_at`, `user_id`. **Ajout seulement** : un déclencheur refuse UPDATE et DELETE, comme `platform.audit_log`. Pas encore de partitionnement mensuel (écart noté au DAT §7, à faire quand le volume le demandera).
- **`goods_types`** : `code`, libellés fr/en/ar, `sort`, `active`. Remplie par `pnpm db:seed` avec la liste de la décision n° 111.

**Migrations** :
- `…_shipments_init` : tables, CHECK, déclencheur ;
- `…_identity_parcels_rights` : droits des rôles livrés sur les bases existantes, comme `20261218150000_identity_pro_team_right`.

### Domaine (pur, testé)

- `domain/parcel-state-machine.ts` (DAT §12) : la table des transitions du diagramme est écrite **une seule fois**. Seuls la création (EXCR) et les gardes « modifiable ou supprimable en EXCR seulement » servent aujourd'hui (`409 PARCEL_NOT_EDITABLE`).
- `domain/parcel-ref.ts` : 10 chiffres tirés au hasard (`crypto`), nouvel essai si l'index unique refuse (5 au plus). Mon choix : des références qui se suivent seraient faciles à deviner.
- `domain/parcel-fees.ts` : base + supplément selon la taille (Petit = base), plus l'assurance.
- `domain/parcel-rules.ts`, qui renvoie des `errors[]` sous chaque champ :
  - téléphones de 8 chiffres commençant par 2, 4, 5, 7 ou 9 (DS-03 §4.2) ;
  - délégation du gouvernorat choisi ;
  - COD ≥ 0 ;
  - cartons de 1 à 10 ;
  - TG refusé (`PARCEL_SIZE_NOT_ALLOWED`) ;
  - Récupération refusée (`PARCEL_SERVICE_NOT_AVAILABLE`) ;
  - description de l'échange obligatoire en Livraison + échange ;
  - champs Pro refusés sur un compte Lite (`PARCEL_PRO_FIELD_NOT_ALLOWED`) ;
  - boutique active du compte et dans l'affectation du membre (`SUB_ACCOUNT_NOT_FOUND`) : obligatoire pour un membre affecté, facultative sinon (mon choix ; DS-04 ne dit rien).
- `domain/smart-paste.ts` (DS-03 §4.1) :
  - il reçoit le texte et la liste des gouvernorats et délégations, et compare les noms sans tenir compte des accents ni de la casse ;
  - il en tire le téléphone, le nom, le gouvernorat, la délégation et la note d'adresse ;
  - il propose seulement : il ne crée jamais rien.

### Paramètre (règle d'or n° 7)

`shipments.insurance_fee_millimes` = 10 000 (DS-03 « +10 DT TTC »), dans `application/shipments.settings.ts`.

### Façades d'autres modules (lues par `public/` seulement)

- **`accounts/public`** : nouvelle `AccountsFacade.getShippingProfile(accountId)`. Elle renvoie l'offre, le statut, le coût de base, les suppléments, la délégation de l'adresse de ramassage et les boutiques actives. Le DAT §5 autorise `shipments → accounts`.
- **`GeoFacade`** : `resolveDelegation` existe déjà. Il faut l'agence d'une délégation par son circuit : vérifier si la façade la fournit, sinon l'ajouter.
- Compte du marchand : `scope.accountIds[0]`, comme `AccountResolver.forMerchant` (`accounts/application/account-resolver.ts`). Sans compte : `404 ACCOUNT_NOT_FOUND`. Un compte `DISABLED` est refusé.

### Routes (DAT §8, fonction `parcels` déjà au catalogue `identity/public/permissions.ts`)

| Route | Droit |
| --- | --- |
| `GET /parcels`. Filtres : `state`, `q` (référence, nom, téléphone), `from`, `to`, `governorateId`, `subAccountId`. Pages numérotées (décision n° 96, `core/http/pagination.ts`). Filtre par affectation des boutiques (DS-04 §3.1 ligne 9) | `parcels:READ` |
| `GET /parcels/{ref}`, `GET /parcels/{ref}/timeline` | READ |
| `GET /parcels/form-data` : coûts et suppléments du compte, prix de l'assurance, types de marchandise, boutiques du membre | READ |
| `GET /geo/...` (gouvernorats et délégations) : vérifier qu'un marchand peut les lire, sinon les servir par `form-data` | READ |
| `POST /parcels` : `@Idempotent({ required: true })`, 201 `{ parcel }` | `parcels:WRITE` |
| `PATCH /parcels/{ref}` : `version` ; frais recalculés | WRITE |
| `DELETE /parcels/{ref}?version=` : suppression douce (décision n° 67), EXCR seulement | WRITE |
| `POST /parcels/smart-paste` | WRITE |
| `GET /recipients/{phone}` : dernier colis du compte vers ce numéro (nom, gouvernorat, délégation, adresse). Pas de Trust Score (AV-11) | WRITE |

### Droits des rôles livrés (`identity/public/system-roles.ts` et migration)

| Rôle | Droit `parcels` |
| --- | --- |
| `MARCHAND_LITE` | APPROVE (propriétaire unique) |
| `PRO_GERANT` | APPROVE (« Complet ») |
| `PRO_CONFIRMATEUR` | WRITE |
| `PRO_MAGASINIER` | READ |
| `PRO_AGENT_SAV` | READ |
| `PRO_COMPTABLE` | Masqué |

Le personnel n'a pas accès pour l'instant : les écrans du back-office viendront plus tard.

### Une action = une transaction

Chaque action fait, dans la même transaction :
1. l'écriture du colis, de ses cartons et de son échange ;
2. la ligne de `parcel_events` ;
3. l'audit `shipments.parcel.created`, `updated` ou `deleted`, avec l'auteur, pour la traçabilité de DS-04 §3.2, sans aucune donnée personnelle ;
4. l'événement d'outbox du même nom (`public/events.ts`).

Le consommateur `shipments.realtime` envoie ensuite `shipments.parcel.changed` `{ ref, version }` dans la salle `account:{id}`.

### Fin de phase

- Nouveaux codes d'erreur traduits en fr, en et ar dans `packages/i18n/src/locales/*/errors.json`.
- `pnpm --filter @droppex/api openapi:export`, puis `pnpm generate`.

## Phase 2 : portail, `apps/portal/src/features/`

Toute la partie Phase 2 reprend des composants qui existent déjà, recopiés du back-office si besoin : `PageHeader`, `Field`, `FormSection`, `RadioCards`, `PhoneInput`, `ConfirmDialog`, `ActionsMenu`, `TablePagination`, `useUrlPagination`, `Hint`, `ProLockedPage`, `OfferPill`.

### Navigation et coquille

- `shared/permissions/permissions.ts` : `FEATURES.parcels = 'parcels'`.
- `app/layouts/navigation.ts` : entrées « Créer colis » et « Gestion des colis » (DS-03 §2).
- En-tête : boutons « + Créer colis » et « Créer colis + Échange » (DS-03 §3.1), affichés avec `parcels` Édition.
- Palette `Ctrl+K` : recherche de colis par S…, nom ou téléphone, par `GET /parcels?q=`.
- Tableau de bord : les tuiles « Créer un colis » et « Gestion des colis » deviennent des liens.

### `parcel-create/` : `/parcels/new`, avec `?service=DELIVERY_EXCHANGE`

Un écran en deux colonnes à partir de 1024 px (Destinataire à gauche, Expédition à droite), empilé en dessous.

**En haut** : le Smart Paste. Une zone de texte « Coller le message du client », dont le résultat remplit les champs et que le marchand vérifie ensuite.

**Bloc Destinataire** :
- Mobile 1. Après 8 chiffres, le formulaire appelle `GET /recipients/{phone}` et remplit les champs encore vides. Si un champ est déjà saisi, il propose « Reprendre les coordonnées » au lieu de l'écraser.
- Mobile 2, nom, gouvernorat, délégation (liste filtrée par le gouvernorat), note d'adresse.

**Bloc Expédition** :
- COD en DT (« Montant total à encaisser auprès de votre client »).
- Taille P, M ou G, avec le prix de chacune.
- Frais calculés en direct, dans un champ grisé.
- Service en `RadioCards` : Récupération désactivée avec un `Hint` « bientôt ». En Livraison + échange, « Article à récupérer » est obligatoire.
- Nombre de cartons de 1 à 10, type de marchandise, remarque.
- Case d'assurance, qui ouvre la fenêtre de confirmation avec le texte de DS-03.

**Encadré d'aide** : les deux rappels de DS-03 §4.2.3.

**Section Pro**, pour un compte Pro seulement (cachée en Lite, ces champs n'étant pas dans les fonctions 🔒 de DS-03 §1) : boutique, Order ID, ouverture autorisée, fragile, créneau.

**Boutons** : « Enregistrer » (ouvre la fiche) et « Enregistrer et créer un autre » (garde le service, la taille, le type et la boutique). Une `Idempotency-Key` par tentative. Erreurs du serveur sous leur champ. « Enregistrer et imprimer » attend le lot 2.

### `parcels/` : `/parcels`, `/parcels/:ref`, `/parcels/:ref/edit`

**Liste** :
- Onglets « Colis créés (EXCR) » et « Colis actifs » (états autres que EXCR ; vide jusqu'au lot 2, avec un état vide qui l'explique).
- Filtres dans l'adresse : recherche, dates, gouvernorat, boutique.
- Tableau `TanStack Table` à partir de 1024 px : référence, destinataire, téléphone, délégation, COD, taille, service, boutique (Pro), date. Cartes empilées en dessous.
- Actions « Modifier » et « Supprimer » qui nomment le colis (« Supprimer le colis S… »), en EXCR et avec Édition seulement.
- Pages numérotées.

**Fiche** :
- destinataire, expédition, frais ;
- cartons S…-n/N ;
- échange E… avec son statut ;
- frise chronologique (`timeline`) ;
- menu Actions (modifier ou supprimer, en EXCR).

**Modification** : le même formulaire que la création, avec la `version`.

### Commun

- Temps réel : `parcels-realtime.ts` écoute `shipments.parcel.changed` et invalide les requêtes de la liste et de la fiche.
- Textes : espace `portal:parcels.*` en fr, en et ar. Montants au format 0,000 DT, dates à l'heure de Tunis.

## Phase 3 : tests

**Unitaires de l'API** : machine à états, frais, référence, règles, Smart Paste. Chaque nom de test commence par la règle (`DS-03 §4.2 : …`).

**Intégration de l'API** : `test/parcels.int-spec.ts` vérifie :
- la création en Lite, en Pro, en Livraison + échange et avec plusieurs cartons ;
- les frais et l'assurance ;
- les refus : TG, Récupération, champs Pro sur un compte Lite, boutique hors affectation ;
- la modification et la suppression en EXCR, et `409 VERSION_CONFLICT` ;
- l'anti-doublon ;
- l'isolement entre comptes (404) ;
- l'auto-complétion limitée au compte et le Smart Paste ;
- l'outbox, l'audit et `parcel_events` ;
- le déclencheur qui refuse UPDATE et DELETE sur `parcel_events`.

Il faut aussi :
- ajouter les nouvelles routes à `permissions-matrix.int-spec.ts` ;
- ajouter `ownership.json` et le module à `soft-delete.spec.ts` ;
- mettre à jour `openapi-snapshot` ;
- ajouter les tables à `resetData`.

**Portail** (Vitest et MSW) : création (Smart Paste, auto-complétion, assurance, échange, « créer un autre »), liste et filtres, suppression, Comptable sans accès, Magasinier en lecture, champs Pro cachés en Lite, menu selon les droits.

**Bout en bout** : `e2e/tests/portal-parcels.spec.ts` à 1440, 768 et 375 px. Parcours : créer, retrouver dans la liste, modifier, supprimer.

**Optionnel** : `pnpm db:seed:demo` crée quelques colis EXCR par compte de démo, avec le test `seed-demo` mis à jour.

## Phase 4 : documentation

- `apps/api/src/modules/shipments/CLAUDE.md` (nouveau) ;
- `apps/portal/CLAUDE.md` : nouveaux écrans, et retrait de « Pas encore » de ce qui est fait ;
- `apps/api/CLAUDE.md` (liste des modules) ;
- `CLAUDE.md` racine : état et écarts (`parcel_events` sans partitionnement, `insurance_fee_millimes`, avancées de l'étape 5) ;
- `accounts/CLAUDE.md` (nouvelle façade).

## Vérification

1. `pnpm typecheck`, `pnpm lint` et `pnpm format:check` passent.
2. `pnpm test` (API et portail) passe.
3. `pnpm infra:up`, puis `pnpm test:int` passe.
4. `pnpm e2e` passe (projets `portal-*`).
5. Essai à la main avec `pnpm dev` et un compte de démo Lite, puis Pro :
   - créer un colis par Smart Paste ;
   - créer un colis Livraison + échange (S… et E…) ;
   - créer un colis de 3 cartons ;
   - vérifier les frais P, M et G et l'assurance ;
   - modifier, puis supprimer ;
   - vérifier que la liste se met à jour seule dans un second onglet ;
   - avec un Confirmateur affecté, ne voir que ses boutiques.

   Le tout à 375 px, en sombre et en arabe.
6. Swagger `/docs` montre les nouvelles routes.

Pas de commit sans demande. Travail sur une branche `feat/portal-parcels` partant de `develop`.
