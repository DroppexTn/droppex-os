# apps/portal — CLAUDE.md

Portail web des clients externes : marchands **Dropship Lite** et **Pro Sender** (et leurs équipes), gérants et agents de **Droppex Office**. Voir aussi le `CLAUDE.md` racine, `apps/backoffice/CLAUDE.md` (mêmes règles web, dont il reprend le code) et le [guide UI/UX](../../docs/ui-ux/README.md) (§5.1 « Coquille du portail »).

## Aujourd'hui (étape 0 : coquille, connexion, tableau de bord, Mon compte, Mes boutiques, Mon équipe ; lot 1 des colis : Créer colis et Gestion des colis)

React + Vite, port 5173. Le code vient du back-office, **recopié puis adapté au client** (choix du maître d'ouvrage le 18/12/2026 : pas de paquet partagé pour l'instant ; la mise en commun viendra quand les deux sites auront assez de recul). Une correction faite d'un côté se reporte de l'autre.

### Organisation de `src/`

```
app/        providers.tsx · router.tsx · session-gate.tsx · route-error.tsx
            layouts/ (app-shell, auth-layout, auth-panel, brand, sidebar-nav, sidebar-footer, sidebar-toggle,
            navigation.ts, global-search, notifications, user-menu, lock-button)
shared/     api/ (queryClient) · auth/ (session, session-store, use-me, require-auth, redirect)
            screen-lock/ (décision n° 101, clés `droppex.portal.lock`, `lock-ended`, `activity`)
            components/ (PageHeader, états, Field, FormSection, PasswordInput, PinInput, SubmitButton, Hint,
            PreferencesPill, StatusPill, MfaStatus, BlobImage, ProLockedPage, RadioCards, PhoneInput, UserAvatar,
            CredentialsShareDialog, ActionsMenu…) · phone/ (+216, 8 chiffres, `loginIdentifier`) · permissions/ (FEATURES, hasLevel, useCan, Forbidden)
            forms/ · hooks/ · stores/preferences.ts (`droppex.portal.preferences`)
            errors.ts · files.ts (logo : types, 2 Mo) · format.ts · keyboard.ts · i18n.ts · realtime.ts · config.ts
features/   auth · home · account · notifications · shops (Mes boutiques, DS-04 §10) · team (Mon équipe, DS-04 §3)
            parcel-create (Créer colis, DS-03 §4, DS-04 §4.1) · parcels (Gestion des colis, fiche, DS-03 §5)
test/       setup.ts · server.ts (MSW) · fixtures.ts (`makeMe` : propriétaire MERCHANT, rôle Marchand Lite) · render.tsx
```

Une fonctionnalité n'importe jamais l'intérieur d'une autre ; ce qui sert à plusieurs remonte dans `shared/`. Les futures fonctionnalités (DAT §13 : dashboard, parcel-create, parcels, pickup-request, inbound-returns, imports, bank, complaints, live-rescue, team, shops, office-counter, office-cash, downloads, settings) viendront ici, gardées par les droits **et l'offre**.

### Données et session

Identiques au back-office (client généré `@droppex/api-client`, TanStack Query, Zustand pour les réglages locaux seulement, jeton d'accès en mémoire + cookie `HttpOnly`), avec ces différences :

- `configureApiClient` est appelé **sans** `clientApp` : l'API voit l'application `web` (portail, `client-apps.ts`) et pose le cookie `droppex_refresh` (décision n° 52).
- **Clients seulement** : après `GET /me`, `startSession` ferme la session d'un compte dont l'audience n'est ni `MERCHANT` ni `OFFICE` (avis `CLIENTS_ONLY`, « Espace réservé aux clients Droppex »). Le serveur accepte encore ces comptes sur le portail : **question n° 103**.
- Connexion par e-mail ou téléphone 1 (8 chiffres) + mot de passe provisoire reçu du commercial (décisions n° 70, 98, 100), puis code par e-mail si la 2FA du compte est activée (décision n° 48). Mot de passe oublié : « contactez votre commercial » (nouveaux accès depuis la fiche du compte, décision n° 70).
- Langue : fr (défaut), en, **ar** (droite à gauche, décision n° 45) ; celle du profil (`me.locale`) s'applique, le changement part par `PATCH /me/locale`. Les textes propres au portail vivent dans l'espace `portal` de `packages/i18n` ; les espaces `nav`, `auth`, `account`, `lock`, `home`, `ui`, `common`, `errors` sont réutilisés tels quels.
- Droits et offre (DAT §10, §13) : `shared/permissions/` recopié du back-office (`FEATURES = { shops: 'pro.shops', team: 'pro.team' }`, `hasLevel`, `useCan`, page `Forbidden`) ; `allowedNavigation(me)` de `navigation.ts` garde une entrée sans droit demandé, affiche une entrée gardée si le droit est détenu (Lecture au moins), la montre **verrouillée 🔒 PRO** quand c'est une fonction Pro Sender (`pro: true`) et que le compte est en Dropship Lite (DS-03 §1.1 : pastille « PRO » avec `Hint`, nom accessible « Mes boutiques PRO »), la cache sinon ; la palette suit (`paletteGroups(me)`). Pas de périmètre affiché (`ScopeSummary` non repris). `GET /me` porte le compte client du marchand (`me.account` : raison sociale et offre, port `CLIENT_ACCOUNT_SUMMARY` fourni par `accounts`) : pastille d'offre `OfferPill` (Dropship Lite ou Pro Sender, même aspect que le back-office) et raison sociale à côté du titre du tableau de bord et dans l'identité de Mon compte.

### Écrans

| Route | Contenu |
| --- | --- |
| `/login`, `/login/verify` | Même écran que le back-office (identifiant, mot de passe, code à 6 chiffres, pilule langue + thème en en-tête, panneau de marque dès 1024 px), textes client : badge « Espace client », promesse (colis suivis, retours et virements, 24 gouvernorats), « Connexion sécurisée, code par e-mail si activé » |
| `/` | Tableau de bord : salutation par le prénom, pastille de l'offre et raison sociale du compte à côté du titre, carte « Bientôt disponible » (en attente des compteurs de DS-03 §3, DAT §18) avec le lien « Gérer mon compte », puis « Ce qui vous attend » : les **10 menus Lite de DS-03 §2**. « Créer un colis » (parcels Édition) et « Gestion des colis » (Lecture) sont des **liens** vers leurs écrans quand le droit est détenu ; les autres restent des tuiles **informatives** (`<li>`, pastille « À venir », bordure en pointillé, ni lien ni bouton ni survol : rien ne passe pour un écran déjà ouvert) |
| `/notifications` | Comme le back-office (états vides en attendant le module `notifications`) |
| `/parcels/new` (+ `?service=DELIVERY_EXCHANGE`) | **Créer colis** (`features/parcel-create/`, DS-03 §4, DS-04 §4.1, décisions n° 110 à 114) : `ParcelCreateRoute` exige `parcels` Édition (sinon `Forbidden`). Smart Paste en haut (DS-03 §4.1 : `POST /parcels/smart-paste`, remplit **seulement les champs vides**, le marchand vérifie), puis Destinataire (Mobile 1 avec auto-complétion `GET /recipients/{phone}` : remplit sans écraser, sinon bouton « Reprendre les coordonnées de… » ; gouvernorat et délégation par `DelegationPicker`) et Expédition côte à côte dès 1024 px : COD (`MoneyInput`), taille P/M/G en `RadioCards` avec le prix de chacune (jamais TG), frais TTC recalculés en direct (coûts de `GET /parcels/form-data`, décisions n° 99 et 112), service (Récupération visible mais désactivée, AV-18), « Article à récupérer » obligatoire en Livraison + échange, cartons 1 à 10, type de marchandise, assurance confirmée par `ConfirmDialog` (texte DS-03 avec le prix du paramètre). Section **Pro** (compte Pro seulement) : boutique, Order ID / SKU, ouverture autorisée, fragile, créneau ; un compte Lite n'envoie jamais ces champs. Boutons « Enregistrer » (ouvre la fiche) et « Enregistrer et créer un autre » (garde service, taille, type, boutique) ; une `Idempotency-Key` par tentative (`IdempotencyAttempt`) ; erreurs du serveur sous leur champ (`applyServerFieldErrors`). Boutons d'en-tête « + Créer colis » et « Créer colis + Échange » (`create-parcel-buttons.tsx`, DS-03 §3.1, icône seule sous 1024 px), affichés avec `parcels` Édition |
| `/parcels` (+ `/:ref`, `/:ref/edit`) | **Gestion des colis** (`features/parcels/`, DS-03 §5) : `ParcelsRoute` exige `parcels` Lecture. Onglets « Colis créés (EXCR) » et « Colis actifs » (vide avec l'explication du lot 2), filtres dans l'adresse (recherche S… / nom / téléphone, gouvernorat, boutique chez Pro, dates ; sans résultat : état « Aucun colis trouvé » avec « Effacer les filtres », jamais l'invite du premier colis), pages numérotées, `DataTable` (cartes empilées sous 1024 px), noms de géo résolus côté client (`useGeoNames`, routes `geo` en cache) et noms de boutiques par `form-data`. Actions « Modifier / Supprimer le colis S… » (EXCR et Édition seulement, `DeleteParcelDialog` avec `version`). Fiche `/:ref` : destinataire, expédition (cartons S…-n/N, boutique, champs Pro), montants, échange E… avec statut, frise `GET /parcels/{ref}/timeline`, menu Actions. Modification `/:ref/edit` : même formulaire avec `version`, redirige vers la fiche si le colis n'est plus EXCR. Temps réel : `parcels-realtime.ts` (`shipments.parcel.changed`, salle du compte) invalide liste, fiche et frise ; palette `Ctrl+K` : recherche de colis par `GET /parcels?q=` (2 caractères au moins, `parcels` Lecture) |
| `/shops` | **Mes boutiques** (`features/shops/`, DS-04 §10, décisions n° 104 et 105) : `ShopsRoute` choisit l'écran selon `pro.shops` (équipe Pro), la page verrouillée `ProLockedPage` pour un compte Lite (« Réservé à l'offre Pro Sender : contactez votre commercial Droppex », sans prix ni bouton : la fenêtre d'essai / abonnement de DS-03 §9.2 attend la question n° 20), `Forbidden` sinon. `ShopsPage` : cartes (logo `Blob` par `useSubAccountsLogo`, nom, date), pastille de l'offre et raison sociale en en-tête ; avec Édition (gérant) : « Ajouter une boutique », fenêtre `shop-dialog.tsx` recopiée du back-office sur les routes du marchand (`POST /sub-accounts/files`, `subAccountsCreate`, `subAccountsUpdate`), « Modifier / Supprimer la boutique X » (`ConfirmDialog`, `version`) ; en Lecture (Comptable, Confirmateur…) : « en lecture », le serveur ne renvoie que les boutiques affectées. Temps réel : `shops-realtime.ts` (`listenShopChanges` branché dans `main.tsx`) recharge la liste et le logo à chaque `accounts.sub_account.changed` (salle du compte). |
| `/team` (+ `/new`, `/:id`) | **Mon équipe** (`features/team/`, DS-04 §3 et §3.1, décisions n° 106 et 107) : `TeamRoute` choisit l’écran selon `pro.team` (Lecture), la page verrouillée `ProLockedPage` (`shared/components/`) pour un compte Lite, `Forbidden` sinon. `TeamPage` : cartes (avatar `UserAvatar`, nom, pastille « Propriétaire » ou profil, « Désactivé » s’il y a lieu, boutiques affectées par nom ou « Toutes les boutiques », dernière connexion), propriétaire en tête sans fiche, chaque collaborateur ouvre sa fiche ; avec Validation sur un compte **Pro** : « Ajouter un collaborateur » (`/team/new`) ; compte repassé en Lite : avis « Gestion de l’équipe gelée », aucune action (décision n° 107). `member-create-page.tsx` (recopie allégée de la création d’un compte du back-office) : Identité (nom, e-mail, téléphone `PhoneInput` ; pas de langue : français par défaut, le collaborateur la choisit dans Mon compte), Profil en `RadioCards` (les quatre profils de `GET /team/roles` avec une ligne d’explication tirée de DS-04 §3.1), Boutiques en cases à cocher (`ShopsPicker` de `team-widgets.tsx`, profils affectables seulement ; aucune cochée = toutes ; Comptable : « voit toutes les boutiques »), Accès « Envoyer par e-mail » (grisée sans e-mail) ou « Copier les accès » (`CredentialsShareDialog`, message dans la langue du collaborateur avec le lien du portail, puis la fiche) ; erreurs du serveur sous leur champ (`TEAM_ROLE_NOT_ALLOWED` sous le profil, `SUB_ACCOUNT_NOT_FOUND` sous les boutiques…). `member-page.tsx` : en-tête avec profil et état, cartes Identité (`PATCH /team/users/{id}`) et Accès (profil et boutiques, `PUT …/access`, rappel « ferme les sessions »), menu **Actions** (`ActionsMenu` recopié : accès par e-mail ou à copier, désactiver / réactiver, « Retirer de l’équipe » par `ConfirmDialog` puis retour à la liste) ; propriétaire et compte gelé : lecture seule. Temps réel : `team-realtime.ts` (`listenTeamChanges`, `identity.team_member.changed`) recharge la liste et la fiche. Textes `portal:team.*` et `access:users.actions.*` réutilisés. |
| `/account` | Mon compte : identité en lecture (nom, e-mail, téléphone, compte client et offre, **rôle**, 2FA ; pas de périmètre ; « gérées par Droppex, contactez votre commercial »), verrouillage de l'écran (décision n° 101, même carte que le back-office), mot de passe (toutes les sessions fermées ensuite), langue fr / en / ar en dernier |

Coquille (guide §5.1–5.2) : barre latérale 256 px réductible à 72 px, tiroir sous 768 px, en-tête 64 px avec palette `Ctrl+K` / `/` (Tableau de bord, Mon compte, Notifications, `paletteGroups()` de `navigation.ts`, « Verrouiller l'écran » si activé, et la **recherche de colis** par S…, nom ou téléphone), cloche, bouton de verrouillage, menu utilisateur (nom et rôle ; Mon compte, Verrouiller, Se déconnecter) ; pied de barre : pilule langue (fr / en / ar) + thème et réduction. Menu : « Tableau de bord », « Créer colis » (`parcels` Édition, `level: 'WRITE'` de `navigation.ts`), « Gestion des colis » (Lecture), « Mes boutiques » et « Mon équipe » (verrouillées 🔒 PRO chez Lite ; les autres menus Lite, puis ceux de DS-04 et DS-05, y entreront avec leurs modules). Infobulles : toujours `Hint`. Trois tailles (1440, 768, 375 px), clair et sombre, arabe de droite à gauche (propriétés logiques seulement).

**Pas encore** (laissé de côté volontairement) : bordereau PDF et « Enregistrer & imprimer », demande de Pick-up et manifeste L… (lot 2 de `shipments`), bouton « Passage au Pro Sender » et fenêtre « Activer (Essai / Abonnement) » de DS-03 §9.2 (AV-34, question n° 20), sélecteur de sous-compte actif dans l'en-tête (DS-04 §10), rôles personnalisés de l’équipe (`/team/roles` en écriture), journal d’audit Pro et productivité des confirmateurs (DS-04 §3.2), fiche complète du compte et RIB dans le profil (module `accounts` côté portail, question n° 91), RG-LITE-15J (question n° 77).

### Tests

- Vitest + jsdom + Testing Library + MSW (`pnpm --filter @droppex/portal test`) : `src/**/*.spec.{ts,tsx}` (connexion et garde d'audience, tableau de bord, Mon compte, verrouillage, pied de barre, Mes boutiques : gérant, Comptable en lecture, Lite verrouillé sans appel à l'API, menu selon droits et offre ; colis : création (tailles P/M/G et frais en direct, section Pro cachée en Lite et visible en Pro, assurance confirmée, échange obligatoire, service présélectionné, Récupération désactivée, auto-complétion, Smart Paste, envoi avec Idempotency-Key sans champ Pro en Lite, « créer un autre », erreur du serveur sous son champ, Magasinier refusé) et liste (onglets, suppression confirmée, recherche sans résultat avec « Effacer les filtres », Magasinier sans action, Comptable refusé sans appel, menu selon le niveau) ; Mon équipe : liste avec le propriétaire, création avec accès copiés et boutique affectée, profil refusé sous le champ, fiche (changement d’accès, retrait), compte repassé en Lite gelé, Lite verrouillé, menu). Noms commençant par la règle ou la décision.
- Bout en bout : `e2e/tests/portal.spec.ts` et `e2e/tests/portal-parcels.spec.ts` (créer un colis assuré, le retrouver, le modifier, le supprimer), projets `portal-desktop|tablet|mobile` de `pnpm e2e` (compte client créé par l'API avec ses accès copiés, `createClientAccount` de `e2e/support/api.ts`).

### Variables

`.env` de l'application (ignoré par git), modèle `.env.example`. Seules les `VITE_*` sont lues, figées dans le site à la construction : jamais de secret. Adresse de l'API dans `src/shared/config.ts` (`VITE_API_URL`, par défaut http://localhost:3000). L'API n'accepte que les sites de `WEB_ORIGINS` (CORS) ; le lien des e-mails d'accès des comptes clients est `PORTAL_URL` côté API.

## Cible (DAT §13)

**Publics** : marchands **Dropship Lite** et **Pro Sender** et leurs équipes, gérants et agents de **Droppex Office**. Lite et Pro partagent le même code : les fonctions Pro sont visibles mais verrouillées chez Lite. L'Office a la même ergonomie que Dropship. Responsive et installable sur téléphone (AV-07 non tranché).

**Un seul responsable par information** :

| Bibliothèque | Responsable de | Interdit |
| --- | --- | --- |
| TanStack Query + client généré (Orval, `packages/api-client`) | Toutes les données du serveur | Appels écrits à la main |
| Zustand | Session, sous-compte actif, mode sombre, réglages locaux | Copier des données du serveur |
| React Hook Form + Zod | Formulaires, mêmes règles que le serveur | — |
| TanStack Table | Grands tableaux, tri/filtres/pagination côté serveur | Filtrer des milliers de lignes dans le navigateur |
| React Router | Pages par fonctionnalité, gardées par droits **et offre** | — |
| Socket.IO client | Rafraîchir les bonnes données, sons | Servir de source de données |
| i18next | Textes en français, montants 0,000 DT, heure de Tunisie | Texte écrit en dur |

Filtres dans l'adresse de la page. Organisation par `src/features/<fonctionnalité>/` ; une fonctionnalité n'importe jamais l'intérieur d'une autre (le commun va dans `src/shared/` ou `packages/ui`).

**Comportements communs** : erreurs traduites depuis le code du serveur ; squelettes de chargement ; listes vides avec action suivante ; boutons désactivés pendant l'envoi ; identifiant anti-doublon sur chaque action importante ; les droits cachent ce qui n'est pas permis mais **le serveur reste seul juge**.

## Où lire

- Technique : DAT §13 (arborescence complète), §8 (API), §10 (droits).
- Métier : DS-03 Dropship Lite, DS-04 Pro Sender, DS-05 Droppex Office (`docs/spec/`). Glossaire : DS-01.
