# Module `shipments` : colis et machine à états

**Seul module qui change l'état d'un colis** (règle d'or n° 1) ; chaque changement laisse une ligne dans `parcel_events`. Sources : DS-03 §4 et §5, DS-04 §2 à §4, DS-01 §1 et §2, DAT §5, §7, §8, §12. Décisions : `docs/open-questions.md` n° 110 à 114, bordereaux n° 117 à 120 ; questions ouvertes n° 115 (délégation sans circuit) et 116 (type de marchandise par défaut).

**État : lot 1 (décision n° 110)** — création, modification et suppression d'un **brouillon EXCR** depuis le portail, liste (onglets « Colis créés » et « Colis actifs »), fiche avec frise, Smart Paste, auto-complétion par téléphone, champs Pro. **Bordereaux PDF** (décisions n° 117 à 120) : un ou plusieurs colis, A4 standard ou A4 éco 2 / 4 par page, préparés en tâche de fond. **Reste du lot 2** : demande de Pick-up (manifeste L…, passage en END, module `pickup`).

## Tables (schéma PostgreSQL `shipments`, `ownership.json`)

| Table | Rôle |
| --- | --- |
| `parcels` | Colis : `ref` (S + 10 chiffres **tirés au hasard**, uniques ; des références qui se suivent seraient devinables), compte et boutique (`account_id`, `sub_account_id` facultatif), destinataire (nom, `phone1`/`phone2` 8 chiffres en 2/4/5/7/9, gouvernorat, délégation, note d'adresse), montants en millimes BIGINT (`cod_millimes` ≥ 0, `delivery_fee_millimes` = coût du compte + supplément M/G, TTC, décisions n° 99 et 112 ; `insurance_fee_millimes` si assurance), `size_declared` (P/M/G/TG ; TG refusé au marchand, décision n° 112), `service` (DELIVERY, DELIVERY_EXCHANGE ; PICKUP_RETURN refusé, AV-18), `cartons_count` (CHECK 1 à 10), `goods_type_id`, champs Pro (`order_id`, `opening_allowed`, `fragile`, `time_slot`, décision n° 114), `state` (18 états de DS-01 §1) + `state_at`, `origin_branch_id` (agence du compte), `dest_branch_id` (agence du circuit de la délégation, décision n° 65 ; **nul si la délégation n'a pas de circuit**, question n° 115), `created_by`, `version`, `deleted_at` |
| `cartons` | Sous-étiquettes S…-n/N (DS-01 §2 : elles n'existent qu'à plusieurs cartons, un envoi d'un seul carton garde la référence S… telle quelle), créées avec le colis, **remplacées en bloc** quand le nombre change (exception de la décision n° 67, allowlist `carton` de `soft-delete.spec.ts`) |
| `exchange_items` | Échange E… (mêmes 10 chiffres que le S…, DS-01 §2 ; décision n° 113) : `description` obligatoire (DS-04 §4.1.5), `status` (PENDING/COLLECTED/AT_DEPOT/RETURN_TRANSIT/RECEIVED ; seul PENDING est posé au lot 1), suppression douce quand le service quitte l'échange |
| `parcel_events` | Journal du colis (DAT §7) : `from_state`, `to_state`, `event_type` (CREATED/UPDATED/DELETED), `occurred_at`, `user_id`, `data` JSON sans donnée personnelle. **Ajout seulement** : déclencheur `parcel_events_append_only` (comme `audit_log`). Pas encore partitionné par mois (écart au DAT §7, à faire quand le volume le demandera) |
| `label_batches` | Lots de bordereaux (décisions n° 117 et 119) : compte, demandeur, `format` (`A4`, `A4_ECO_2`, `A4_ECO_4`), `parcel_ids uuid[]` (ordre de la demande), `label_count`, `status` (`PENDING` → `READY` ou `FAILED`), `file_id` (PDF dans `platform.files`, usage `PARCEL_LABELS`, rattaché au lot), `error_code`, `completed_at`. CHECK : au moins un colis et une étiquette, `READY` ⇔ fichier présent. Jamais supprimés (passage `PENDING` → fin par `updateMany` conditionné) |
| `goods_types` | Types de marchandise (OP-14, décision n° 111) : 7 entrées de DS-03 §4.2 remplies par `pnpm db:seed` (`prisma/seed/shipments/goods-types.json`), libellés fr/en/ar, `sort`, `active` |

Colonnes de `parcels` pour l'impression (décision n° 119, écart au DAT §7) : `label_printed_at`, `label_print_count` (CHECK ≥ 0), posées quand un lot est prêt, **sans changer `version`**.

Migrations : `20261219080221_shipments_init` (tables, CHECK, déclencheur), `20261219081500_identity_parcels_rights` (droits des rôles livrés), `20261219100255_shipments_labels` (lots, colonnes d'impression, CHECK), `20261219100300_identity_labels_rights` (droits `labels`, décision n° 120).

## Domaine (`domain/`, pur, testé)

- `parcel-state-machine.ts` : la table des transitions du DAT §12, écrite une seule fois ; `INITIAL_PARCEL_STATE = 'EXCR'`, `canTransition`, `isDraft` (seul un brouillon EXCR se modifie ou se supprime, `409 PARCEL_NOT_EDITABLE`).
- `parcel-ref.ts` : `generateParcelRef()` (S + 10 chiffres par `crypto.randomInt`), `exchangeRefFor` (E + mêmes chiffres), `cartonRef` (S…-n/N). Collision : l'index unique refuse, 5 tirages au plus puis `503 PARCEL_REF_EXHAUSTED`.
- `parcel-fees.ts` : base + supplément M/G + assurance (paramètre), en bigint.
- `parcel-rules.ts` : `parcelProblems()` → `errors[]` par champ (TG, service indisponible, description d'échange, champs Pro sur un compte Lite, boutique de l'affectation du membre — obligatoire pour un membre affecté, facultative sinon).
- `smart-paste.ts` : `parseClientMessage(texte, référentiel)` (DS-03 §4.1) : téléphones (+216 retiré, chiffres recollés), nom, gouvernorat et délégation par leurs noms sans accents ni casse, note d'adresse. **Propose seulement, ne crée jamais rien.**
- `label-sheets.ts` : étiquettes d'un lot (une par carton, S… ou S…-n/N, plus le talon E… d'un échange, DS-01 §2, DS-10 §5.2), `labelCount`, découpe en pages (1, 2 ou 4 par page). `label-qr.ts` : contenu du QR `DPX1|ref|codMillimes|phone1|service` (DS-06 §7.1, versionné pour l'application Livreur). `label-errors.ts` : `LABEL_PARCELS_NOT_FOUND` (422, `errors[]` par rang `parcelIds.i`), `LABEL_BATCH_TOO_LARGE` (422), `LABEL_BATCH_NOT_FOUND` (404), `LABEL_BATCH_NOT_READY` (409) ; échecs du rendu `LABEL_RENDER_FAILED`, `LABEL_PARCELS_NOT_FOUND`.
- `parcel-errors.ts` : tous les codes du module (traduits fr/en/ar dans `errors.json`).

## Routes (`/api/v1`, fonction `parcels`, décision n° 114)

Contrôleur `api/parcels.controller.ts`, schémas `api/parcels.schemas.ts`, actions `application/parcel.commands.ts`, lectures `application/parcel.queries.ts`, base `infrastructure/parcels.repository.ts`.

| Route | Droit |
| --- | --- |
| `GET /parcels` (onglet `tab=EXCR\|ACTIVE`, filtres `state`, `q` (référence, nom, téléphone), `from`, `to`, `governorateId`, `subAccountId` ; pages numérotées, décision n° 96), `GET /parcels/form-data` (coûts du compte, prix de l'assurance, types de marchandise, boutiques du membre — **déclaré avant `GET /parcels/{ref}`**), `GET /parcels/{ref}`, `GET /parcels/{ref}/timeline` | `parcels:READ` |
| `POST /parcels` (201, `@Idempotent({ required: true })` : une `Idempotency-Key` par tentative), `PATCH /parcels/{ref}` (`version`, frais recalculés), `DELETE /parcels/{ref}?version=` (204, suppression douce, EXCR seulement), `POST /parcels/smart-paste`, `GET /recipients/{phone}` (dernier colis du compte vers ce numéro, `null` sinon ; pas de Trust Score, AV-11) | `parcels:WRITE` |

Bordereaux (fonction `labels`) : contrôleur `api/labels.controller.ts`, schémas `api/labels.schemas.ts`, action `application/label.commands.ts`, lectures `application/label.queries.ts`, base `infrastructure/label-batches.repository.ts`.

| Route | Droit |
| --- | --- |
| `POST /labels` `{ parcelIds (1 à 2000, doublons retirés), format }` (202, `@Idempotent({ required: true })`) | `labels:WRITE` |
| `GET /labels/{id}` (état du lot), `GET /labels/{id}/pdf` (PDF lu depuis S3 **à travers l'API**, `inline; filename="bordereaux-<date de Tunis>.pdf"`, `no-store`, `nosniff` ; `409 LABEL_BATCH_NOT_READY` avant la fin) — **demandeur seulement**, `404` sinon | `labels:READ` |

`GET /parcels` accepte aussi `printed=true` ou `printed=false` ; liste et fiche portent `labelPrintedAt` et `labelPrintCount`.

**Droits `labels`** (décision n° 120, DS-04 §3.1 ligne 4) : `MARCHAND_LITE` et `PRO_GERANT` APPROVE, `PRO_MAGASINIER` WRITE, `PRO_CONFIRMATEUR` et `PRO_AGENT_SAV` READ, `PRO_COMPTABLE` masqué.

**Droits des rôles livrés** (décision n° 114, DS-04 §3.1 ligne 3) : `MARCHAND_LITE` et `PRO_GERANT` APPROVE, `PRO_CONFIRMATEUR` WRITE, `PRO_MAGASINIER` et `PRO_AGENT_SAV` READ, `PRO_COMPTABLE` masqué. Le personnel n'a pas encore la fonction (écrans du back-office plus tard).

**Compte et périmètre** : le compte est `scope.accountIds[0]` (`MerchantShipperResolver`, `404 ACCOUNT_NOT_FOUND` sans compte), profil lu par `AccountsFacade.getShippingProfile`. Un membre affecté à des boutiques (périmètre `SUB_ACCOUNT`, DS-04 §3.1 ligne 9) ne voit que les colis de ses boutiques (les colis sans boutique lui sont cachés) et crée dans l'une d'elles. Compte `DISABLED` : lecture permise, écriture `409 ACCOUNT_DISABLED` (décision n° 110).

## Règles des actions (une action = une transaction)

- **Création** (`POST /parcels`) : règles du domaine (`errors[]`), type de marchandise actif (`422 PARCEL_GOODS_TYPE_NOT_FOUND`), délégation de la liste officielle (`422 DELEGATION_NOT_FOUND`) et du gouvernorat choisi (`422 ACCOUNT_DELEGATION_MISMATCH`), agence de destination par le circuit (`GeoFacade.resolveDelegation` ; nulle sans circuit, question n° 115) ; frais calculés (`parcelFees` + paramètre `shipments.insurance_fee_millimes` = 10 000, décision n° 112) ; référence tirée avec 5 essais ; cartons et échange E… (service DELIVERY_EXCHANGE) créés avec le colis ; ligne `parcel_events` CREATED ; audit `shipments.parcel.created` (référence, compte, service, taille, cartons — **jamais** le destinataire) ; événement d'outbox du même nom.
- **Modification** (`PATCH`) : brouillon EXCR seulement, `version` (0 ligne = `409 VERSION_CONFLICT`) ; valeurs fusionnées revérifiées, frais recalculés ; cartons remplacés en bloc si le nombre change ; l'échange suit le service (créé, description mise à jour, ou suppression douce) ; `parcel_events` UPDATED, audit (noms des champs changés), événement.
- **Bordereaux** (`POST /labels`, `application/label.commands.ts`) : compte actif (`409 ACCOUNT_DISABLED`), plafond `shipments.labels_max_per_batch` ; colis du compte, non supprimés, visibles par le membre (affectation aux boutiques), sinon `422 LABEL_PARCELS_NOT_FOUND` ; lot `PENDING`, audit `shipments.labels.requested` (compte, format, **références**, nombre d'étiquettes ; jamais le destinataire, DS-04 §3.2), événement `shipments.label_batch.requested`. Rendu (worker lourd, `application/label-batch.renderer.ts`) : colis relus dans l'ordre demandé, profil d'étiquette par `AccountsFacade.getLabelProfile` (nom, téléphone, adresse de ramassage, boutiques **même supprimées** avec leur logo), lieux et codes d'agence par `GeoFacade`, HTML par `documents/label-template.ts` (valeurs échappées par `core/documents/html.ts`, code 128 et QR en SVG par bwip-js, polices incluses), PDF par `ChromiumService` ; puis **une transaction** : fichier rangé (`FilesService.storeGenerated`), lot `READY`, colis marqués imprimés, événement `shipments.label_batch.completed`. Dernier essai en échec : lot `FAILED` (`LABEL_RENDER_FAILED`) et même événement. Journaux : identifiant, taille et durée seulement.
- **Suppression** (`DELETE`) : brouillon EXCR seulement, douce (décision n° 67, la référence n'est pas réutilisée) ; `parcel_events` DELETED, audit, événement.

## Événements (DAT §9, `public/events.ts`)

`shipments.parcel.created`, `updated`, `deleted` (objet `parcel`, version après l'action, périmètre `branchId` + `accountId` ; contenu `ParcelChangedPayload` : identifiants et état seulement). Consommateur `shipments.realtime` (`shipments-events.module.ts`, worker critique) : message `shipments.parcel.changed` `{ id, ref, accountId, version }` à la salle `account:{id}` ; l'écran recharge par l'API, qui revérifie droits et affectation. Les salles d'agence viendront avec les écrans du personnel.

`shipments.label_batch.requested` et `shipments.label_batch.completed` (objet `label_batch`, contenu `LabelBatchPayload` : lot, compte, demandeur, état). Consommateurs (`label-batch.consumer.ts`, worker critique) : `shipments.labels.queue` ajoute la tâche `shipments.labels.render` à la file `documents` (identifiant `labels.<lot>`, 3 essais, délai croissant) ; `shipments.labels.realtime` envoie `shipments.labels.completed` `{ id, status, accountId }` à la salle `account:{id}`. Traitement : `label-batch.processor.ts` (`@Processor(QUEUES.documents, { concurrency: 2 })`), seul fournisseur de `shipments-documents.module.ts`, chargé par le worker lourd (`MODULES_BY_QUEUE` de `src/worker.module.ts`).

## Paramètres

`shipments.insurance_fee_millimes` = 10 000 (« +10 DT TTC », DS-03 §4.2, décision n° 112) ; bordereaux (décisions n° 118 et 120) : `shipments.labels_max_per_batch` = 500 (DAT §19), `shipments.labels_carrier` (raison sociale, RC, patente, adresse de l'ancien BR, à confirmer), `shipments.labels_disclaimer` (mention de casse en arabe) ; `application/shipments.settings.ts`.

## Pas encore, et pourquoi

| Élément | Attend |
| --- | --- |
| Étiquettes thermiques 10×10 / 10×15 | Étape 5 (décision n° 117, AV-16) |
| Bordereaux imprimés par le personnel (back-office) | Écrans du personnel |
| Demande de Pick-up (manifeste L…, EXCR → END) | Lot 2, module `pickup` |
| Service « Récupération » (PICKUP_RETURN) | AV-18 (cycle de vie absent de DS-04 §2.2) |
| Tarif TG | Question n° 25 |
| Statuts d'échange au-delà de PENDING | Étape 2 (ramassage) |
| Partitionnement mensuel de `parcel_events` | Volume (écart au DAT §7) |
| Type de marchandise par défaut du compte | Question n° 116 |
| `delivery_mode` OFFICE (PUDO) | Étape 6 (DS-05) |

## Dépendances (DAT §5)

`shipments` appelle les façades `accounts` (`accounts/public/accounts-public.module.js` : profil d'expédition, boutiques actives, profil d'étiquette `getLabelProfile`) et `geo` (`geo/public/geo-public.module.js` : `resolveDelegation`, `referentialNames` pour le Smart Paste, `describePlaces` et `branchCodes` pour les bordereaux), et `core/documents` (Chromium, worker lourd seulement). Jamais l'inverse.

## Tests

Unitaires du domaine (`domain/*.spec.ts`) : machine à états, références (dont le carton unique sans sous-étiquette), frais, règles, Smart Paste. Intégration `test/parcels.int-spec.ts` : création (frais P/M/G, assurance, cartons, échange E…, anti-doublon, compte désactivé), refus par champ (service, échange, champs Pro en Lite, délégation d'un autre gouvernorat, type inconnu, boutique étrangère ou hors affectation), modification et suppression (EXCR seulement, `VERSION_CONFLICT`, déclencheur ajout seulement), liste (onglets, recherche, pages), isolement entre comptes, auto-complétion, Smart Paste, outbox et audit sans donnée personnelle. Bordereaux (`test/labels.int-spec.ts`, Chromium réel) : demande (étiquettes et pages, audit, outbox), clé anti-doublon exigée, colis d'un autre compte ou supprimé, plafond, compte désactivé, lot lisible par le demandeur seul, parcours complet par le worker (PDF et nombre de pages, fichier rattaché, colis imprimés, filtre `printed`, message temps réel), réimpression, **100 bordereaux en moins de 30 s** (DAT §15). Matrice des droits (`permissions-matrix.int-spec.ts`, 12 routes), `ownership.spec.ts`, `soft-delete.spec.ts` (allowlist `carton`). Portail : `parcels-page.spec.tsx`, `parcels-labels.spec.tsx`, `parcel-create-page.spec.tsx` (Vitest + MSW) et `e2e/tests/portal-parcels.spec.ts`, `portal-labels.spec.ts` (trois tailles).
