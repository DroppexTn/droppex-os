# apps/backoffice — CLAUDE.md

Back-office web du personnel (siège et agences) et postes du dépôt. Voir aussi le `CLAUDE.md` racine et le [guide UI/UX](../../docs/ui-ux/README.md).

## Aujourd'hui (étape 0 : écrans `identity` et `geo`)

React + Vite, port 5174. Toutes les routes de l'API existante ont leur écran : connexion avec double authentification par e-mail, compte personnel, administration des comptes, rôles et droits (décision n° 50), référentiel géographique et circuits.

### Organisation de `src/`

```
app/        providers.tsx · router.tsx (routes chargées à la demande) · session-gate.tsx (écran d'attente au démarrage)
            route-error.tsx · layouts/ (app-shell, auth-layout, auth-panel, sidebar-nav, sidebar-footer, sidebar-toggle, navigation.ts, global-search, user-menu, notifications)
shared/     api/ (queryClient, invalidate) · auth/ (session, session-store, use-me, require-auth, redirect)
            permissions/ (permissions, use-can, guards) · components/ (DataTable, PageHeader, états, Field, Combobox,
            ConfirmDialog, UnsavedChangesGuard, SubmitButton, PasswordInput, RadioCards, StatusPill, CodeText, RelativeTime…)
            hooks/ (use-url-state, use-debounced-value, use-now, use-countdown, use-branches, use-theme, use-language…)
            stores/preferences.ts · keyboard.ts (raccourcis) · forms/zod-messages.ts · errors.ts · format.ts · scope-shape.ts · i18n.ts · realtime.ts · config.ts
features/   auth · account · home · notifications · admin/{users, roles, geo}
test/       setup.ts · server.ts (MSW) · fixtures.ts · render.tsx
```

Une fonctionnalité n'importe jamais l'intérieur d'une autre : ce qui sert à plusieurs remonte dans `shared/`.

### Données

- **Client généré** `@droppex/api-client` (Orval, voir [packages/api-client/CLAUDE.md](../../packages/api-client/CLAUDE.md)) : hooks TanStack Query (`useAuthProfile`, `useAdminUsersList`…), fonctions et schémas Zod des requêtes (`@droppex/api-client/zod`, réutilisés par React Hook Form : mêmes contraintes que le serveur, règle d'or n° 8). Jamais de `fetch` écrit à la main.
- Configuration dans `shared/auth/session.ts` (`configureApiClient`) : jeton `Bearer`, `Accept-Language`, `X-Droppex-Client: backoffice`, cookie sur `/auth/*` ; un 401 déclenche **un seul** renouvellement partagé puis une seule reprise ; échec → session perdue (cache vidé, notification, retour à `/login?redirect=`).
- Après une écriture : `setQueryData` de la réponse puis invalidation des listes concernées. Les écritures portent la `version` lue (`VERSION_CONFLICT` → alerte « modifié entre-temps » avec « Recharger »).
- Zustand seulement pour les réglages locaux (`shared/stores/preferences.ts` : thème, agence active mémorisée, menu réduit), jamais pour des données du serveur.

### Session (DAT §10, décisions n° 48 à 51)

- Jeton d'accès **en mémoire seulement** (`session-store.ts`) ; le jeton de renouvellement reste dans le cookie `HttpOnly`. Au démarrage : `POST /auth/refresh` puis `GET /me`, sinon écran de connexion.
- Connexion : `POST /auth/login` → `MFA_REQUIRED` → `/login/verify` (code à 6 chiffres envoyé par e-mail, durée lue dans `expiresIn`, renvoi limité par `Retry-After`). L'état de l'étape reste en mémoire, jamais dans l'URL.
- **Personnel seulement** (décision n° 52) : le client envoie `X-Droppex-Client: backoffice` (`clientApp` de `configureApiClient`) ; le serveur refuse les autres publics (`403 AUTH_STAFF_ONLY`) et pose un cookie de session à part (`droppex_backoffice_refresh`). Second contrôle dans `startSession` : un profil dont `audience !== 'STAFF'` ferme la session.
- Après un renouvellement, `GET /me` est relu : les droits ont pu changer (`auth_version`). Changer son mot de passe coupe toutes les sessions → retour à la connexion.
- Langue : celle du profil (`me.locale`) si le back-office la propose (fr, en), sinon celle du poste ; le changement est envoyé par `PATCH /me/locale`.

### Droits (DAT §10)

- `shared/permissions/` : `hasLevel`, `useCan(feature, level)`, `<RequireCan>` sur les routes (page 403 qui nomme le droit manquant), `<LockableButton>` (action visible mais verrouillée, avec une infobulle qui dit pourquoi, guide principe 6). Les créations sans droit sont masquées ; le menu cache ce qui est « Masqué ».
- Libellé d'une fonction de droit : `t(featureLabelKey(code))` (les points du code deviennent `_` : i18next lit le point comme une imbrication), repli sur la description du catalogue.
- Garde-fous de la décision n° 50 reproduits dans l'interface pour l'explication (`features/admin/users/access-rules.ts`) : jamais au-delà de ses propres droits, pas sur son propre compte (« Gérez votre compte depuis Mon compte »), dernier Super Admin, désactiver la 2FA d’un compte demande `APPROVE` (`MfaSwitch` verrouillé sur la valeur enregistrée seulement). **Le serveur reste seul juge.**
- Matrice d'un rôle : `PATCH` n'envoie que les fonctions modifiées (`role-diff.ts`) ; Super Admin verrouillé (`ROLE_LOCKED`).

### Écrans

| Route | Droit | Contenu |
| --- | --- | --- |
| `/login`, `/login/verify` | public | Identifiant e-mail ou téléphone (pas de matricule, question n° 31), code par e-mail ; deux volets : formulaire à gauche, panneau de marque (`auth-panel.tsx` : dégradé `brand` en clair, surface `card` neutre éclairée d’orange en sombre, sans second logo) à droite dès 1024 px ; pilule langue + thème (`PreferencesPill`, la même que dans le menu latéral, boutons de 44 px sous 768 px) en en-tête ; erreurs des champs seulement après le premier envoi puis effacées à la saisie (`mode: onSubmit`), retraduites au changement de langue (`shared/forms/use-localized-errors.ts`) |
| `/` | connecté | Tableau de bord (icône `LayoutDashboard`) : salutation, carte « Bientôt disponible » (aperçu estompé des indicateurs, en attente des modules opérationnels), accès rapides selon les droits |
| `/notifications` | connecté | Toutes les notifications (largeur `max-w-4xl` centrée), onglets Toutes / Non lues (n) dans l’URL (`?tab=unread`), état du temps réel en en-tête ; états vides en attendant le module `notifications` (liste regroupée par jour à venir) |
| `/account` | connecté | Cartes `FormSection` comme les écrans d’administration : identité (lecture), langue, mot de passe (enregistrement en pied de carte) (règle lue dans `me.passwordPolicy` ; compte aux mots de passe faibles permis : « 6 caractères minimum » et avertissement en direct sans blocage, décision n° 60) |
| `/admin/users` (+ `/new`, `/:id`) | `access` READ / APPROVE pour créer | Liste filtrable (URL), comptes les plus récents en tête (ordre du serveur), « Afficher plus » par curseur, avatar aux initiales avant le nom et l’e-mail (`UserIdentity`, `UserAvatar` de `shared/components/user-avatar.tsx` : orange clair pour tous, pastille camion orange pour un livreur ; type lu par les lecteurs d’écran ; même avatar en en-tête de la fiche, sans pilule de type : statut seul à côté du titre), colonne « Rôles » (`UserRolesSummary` : deux rôles en étiquettes puis « +N » avec infobulle), pas de colonne 2FA (onglet Sécurité), filtres sur une seule rangée qui passe à la ligne ; mêmes éléments dans les cartes mobiles ; fiche à onglets Profil (WRITE ; nom, e-mail, téléphone, sans la langue : chaque personne la choisit elle-même), avatar aux initiales du premier et du dernier mot hors annotations (`initials` de `shared/format.ts` : « Chef Sousse (dev) » → « CS »), Rôles et périmètre (APPROVE ; une seule section, un seul enregistrement : rôles et périmètre envoyés ensemble par `PUT …/roles` quand les deux changent ; alerte « Périmètre à mettre en conformité » pour un compte hors règle), Sécurité (2FA activée ou désactivée, mot de passe, sessions) ; menu **Actions** en en-tête de la fiche (`user-actions-menu.tsx`, décision n° 61 ; absent sur son propre compte, verrouillé sans `access` Édition ; chaque action avec une ligne d’aide ; sous 640 px : bouton icône de 44 px gardé sur la ligne du titre (`PageHeader inlineActions`) et feuille en bas de l’écran (`Sheet side="bottom"`, `useMediaQuery(PHONE_QUERY)` de `shared/hooks/use-media-query.ts`) au lieu du menu déroulant) : envoyer les accès par e-mail (désactivé avec « Aucun e-mail sur ce compte » ; échec d’envoi → « Copier les accès à la place »), copier les accès (fenêtre du message prêt à envoyer, dans la langue du compte, focus sur « Copier le message », lien « Ouvrir WhatsApp », mot de passe montré une seule fois), désactiver / réactiver (rappel de la fermeture des sessions), supprimer (code à 6 chiffres affiché à recopier, `ConfirmDialog` `confirmDisabled`, retour à la liste) ; création en trois cartes : Identité, Rôles et périmètre (le périmètre suit les rôles choisis, décision n° 59 : « Choisissez d’abord un rôle », puis Global sans choix, plusieurs agences ou une seule agence selon le plus large des rôles, avec la ligne « Imposé par … » ou l’avertissement de rôles mélangés ; agences gardées quand c’est possible, `fitScopeToKind` de `shared/scope-kind.ts`), Connexion (mot de passe provisoire et interrupteur 2FA ; langue non demandée, français par défaut) ; mots de passe faibles (décision n° 60) : à la création, une carte sous le mot de passe (`WeakPasswordCard`), affichée seulement quand le mot de passe tapé est faible (ou la case cochée) : raisons et conseil d’un mot de passe plus complexe (lettres, chiffres, symboles), puis la case « Autoriser les mots de passe faibles » alignée sous l’icône (pastille « Moins sûr ») ; un refus du serveur passe la carte en rouge (`role="alert"`, focus sur la case) au lieu d’une erreur sous le champ, pour un seul message, interrupteur « Mots de passe faibles autorisés » dans l’onglet Sécurité, présenté comme la 2FA (`WeakPasswordSwitch` : cadre avec icône, aide, interrupteur ; pastille « Moins sûr » ou « Règle standard » en en-tête ; alerte « Sécurité réduite » tant qu’il est activé ; niveau Validation, verrouillé sinon), réinitialisation et « Mon compte » qui suivent le réglage (`me.passwordPolicy`) ; aide « N caractères minimum » lue sur le serveur (`usePasswordPolicy`, `GET /admin/password-policy`), avertissement en direct sans blocage sous le champ (`WeakPasswordWarning`, `shared/forms/password-hints.ts`, indicatif), notification d’avertissement quand le serveur renvoie `passwordWarnings` (réinitialisation et « Mon compte » ; à la création, seule la notification « Compte créé » s’affiche, l’avertissement étant déjà dans la carte) ; « Générer un mot de passe » (`PasswordInput` avec `onGenerate`, `shared/forms/generate-password.ts` : 16 caractères tirés par `crypto.getRandomValues`, sans caractère ambigu) à la création et à la réinitialisation, mot de passe affiché et copié ; interrupteur 2FA pré-coché si un rôle choisi est sensible, puis gardé tel que choisi (décision n° 55) |
| `/admin/roles` (+ `/new`, `/:id`) | `access` READ / APPROVE pour modifier | Liste, type « Rôle système » (cadenas) ou « Rôle personnalisé » (`RoleKindPill`, aussi sur les cartes mobiles ; en-tête de la fiche avec infobulle : système non supprimable, personnalisé supprimable sans titulaire), matrice des droits à 4 niveaux, sensibilité choisie en cartes radio Standard / Sensible à la création et à la modification (décision n° 56 ; verrouillée sur Sensible pour le Super Admin ; rappel que les titulaires gardent leur 2FA, décision n° 55), périmètre des comptes en trois cartes radio Global / Plusieurs agences / Une seule agence (décision n° 59 ; « Une seule agence » par défaut ; verrouillé sur Global pour le Super Admin et sur Une seule agence pour un rôle livreur ; rappel que les titulaires gardent leur périmètre), colonne « Périmètre » (`ScopeKindPill`, dès 1280 px, aussi sur les cartes mobiles), badge « Sensible » et périmètre en en-tête, suppression d'un rôle personnalisé sans titulaire |
| `/geo/governorates` (+ `/:code`) | connecté ; délégation : `geo.referential` APPROVE | « Gouvernorats et délégations » : 24 gouvernorats en cartes avec leur nombre de délégations, recherche de délégation (gouvernorat, circuit, agence) ; fiche : code, nombre de délégations et badge « N sans circuit » en en-tête, « Renommer » (`governorate-dialog.tsx`, code jamais modifié, verrouillé sans `geo.referential` Validation), colonnes Délégation, Circuit (lien vers la fiche du circuit, pastille de zone, « Sans circuit »), Agence (déduite du circuit), Centre GPS (dès 1280 px) ; `?delegation=` ouvre une délégation ; fenêtre de délégation (`delegation-dialog.tsx`) en sections Délégation (nom), Circuit et agence (lecture seule, lien « Choisir le circuit dans l'écran Circuits »), Centre GPS ; aucun délai (décision n° 65) |
| `/geo/branches` (+ `/:id`) | connecté ; écriture : `geo.referential` APPROVE | Agences (HUB / AGENCE), création et modification, circuits de l'agence |
| `/circuits` (+ `/:id`) | `ops.circuits` READ / WRITE / APPROVE pour archiver | Liste : filtres agence et archivés dans l'URL, jours de passage, zone A/B/C avec le libellé de DS-02 §2.1 en infobulle (`CircuitZonePill`), colonne Délégations (« Aucune délégation » en avertissement), ligne qui ouvre la fiche ; fenêtre de circuit : zones en cartes radio avec leur libellé DS-02, indication non bloquante si les jours cochés diffèrent de 6 (A) ou 3 (B) (question n° 35) ; fiche `circuit-page.tsx` : informations (agence, zone, jours, nombre), section « Délégations desservies » (« Retirer la délégation X » immédiat), « Ajouter des délégations » (`circuit-delegations-dialog.tsx` : gouvernorat, filtre, cases ; états Sans circuit / déjà ici / « sera déplacée » / autre agence désactivée ; « Cocher les délégations sans circuit » ; `PUT /circuits/{id}/delegations`, décision n° 65) |

Filtres, onglet et recherche vivent dans l'URL (`use-url-state.ts`) ; la préférence d'agence (`useActiveBranch`, agence du périmètre par défaut) préremplit le filtre agence des listes (le sélecteur d'en-tête a été retiré).

### Erreurs

`shared/errors.ts` : `ApiProblem.code` → `errors:codes.<code>` ; `errors[]` du serveur → erreurs sous les champs (`setError`), jamais seulement dans une notification ; 404 d'une fiche → « Introuvable ou hors de votre périmètre » ; 429 → compte à rebours depuis `retryAfter`. Messages Zod traduits par `shared/forms/zod-messages.ts` (`errors:validation.*`). Libellé unique « 2FA » dans les trois langues ; `MfaStatus` affiche seulement Activée ou Désactivée (décision n° 55). **Chaque erreur sous son champ, et on y va** : `useForm({ shouldFocusError: false })`, `useFormErrorFocus()` (`shared/forms/focus-first-error.ts`) avec `ref={formRef}` sur la balise `<form>`, `handleSubmit(onValid, focusFirstError)` et `focusFirstError()` après chaque erreur du serveur : premier champ en erreur **dans l’ordre de la page** (`aria-invalid`, ou `data-invalid` pour un groupe sans rôle de champ : liste des rôles, périmètre), défilement doux centré (instantané si `prefers-reduced-motion`), focus ; à défaut, l’alerte générale (`role="alert"`). Câblé dans tous les formulaires (compte, profil, sécurité, Mon compte, rôle, agence, circuit, délégation ; la connexion garde son propre focus). E-mail et téléphone : l’erreur du serveur nomme le champ pris (`errors[]`) ; « Renseigner un e-mail ou un téléphone » marque les deux et les quitte dès que l’un est rempli (`useIdentifierErrors`). Plusieurs refus du serveur sur un même champ sont tous affichés (`·` entre eux) ; le type de périmètre attendu de `SCOPE_NOT_ALLOWED_BY_ROLES` est traduit (`errors:scopeKind.*`). Noms et identifiant de connexion nettoyés comme sur le serveur (`trimmed` de `shared/forms/trimmed.ts` : « ␣␣␣ » refusé sous le champ). Téléphone collé avec espaces ou indicatif ramené à ses 8 chiffres (`localPhoneDigits`). L’alerte générale (`ProblemAlert`) vit **dans** la balise `<form>` pour que `focusFirstError` la trouve ; « Recharger » après `VERSION_CONFLICT` efface l’alerte et remet le formulaire à la version relue. Rôles et périmètre d’un compte : erreurs du serveur sous la liste des rôles ou le périmètre. Code de connexion : curseur rendu au champ après un refus, erreur « code incorrect » effacée à la nouvelle saisie. Mon compte : la confirmation est revérifiée quand le nouveau mot de passe change.

### Interface

Composants de `@droppex/ui` (voir [packages/ui/CLAUDE.md](../../packages/ui/CLAUDE.md)) ; pour ajouter un composant shadcn, le faire depuis `packages/ui`. Logo officiel par `Brand` (`app/layouts/brand.tsx`, `DroppexLogo` de `@droppex/ui`, sans texte visible : le nom de l'espace reste le nom accessible du lien) dans la barre latérale, le tiroir et les écrans de connexion ; icône « D » officielle seule (`Brand compact`, `DroppexMark` : D blanc sur rond orange) dans la barre collante mobile et le menu réduit, aussi sur l’écran d’attente (`session-gate.tsx`) ; icône d’onglet `public/favicon.png` et `public/apple-touch-icon.png`, reprises telles quelles de droppex.com. Coquille du guide §5 : barre latérale 256 px (tiroir sous 768 px, élément actif en `primary` plein) réductible à 72 px dès 768 px ; pied de barre (`sidebar-footer.tsx`) : la pilule de préférences réutilisable `PreferencesPill` (`shared/components/preferences-pill.tsx`, aussi en en-tête des écrans de connexion ; avec infobulles ; langue : drapeau + code et chevron, liste fr / en enregistrée sur le profil une fois connecté ; thème : un seul bouton à icône dynamique, lune en clair et soleil en sombre qui se croisent en tournant, `useThemeToggle` de `shared/hooks/use-theme.ts` ; `vertical` pour la colonne, `side` / `align` pour les infobulles et la liste) puis le bouton icône seule de réduction en fin de ligne, dans le même cadre `Pill` ; menu réduit : pilule en colonne (drapeau seul) et réduction dessous (`sidebar-toggle.tsx` : `aria-expanded` / `aria-controls`, raccourci `Ctrl+B` / `⌘+B` hors des champs de saisie ; choix mémorisé dans `preferences.ts` ; réduite, la barre montre le logo en icône, les entrées en icônes seules avec le libellé en infobulle et comme nom accessible, les titres de groupe en traits ; `SidebarLink` calcule l’état actif par `useMatch` car `TooltipTrigger asChild` casse la fonction `className` de `NavLink`), en-tête 64 px avec recherche globale (`global-search.tsx` : palette `Ctrl+K` ou `/` qui ouvre les écrans permis par les droits via `allowedNavigation` ; la recherche de colis et de clients viendra avec leurs modules), cloche de notifications (`notifications.tsx`, panneau vide en attendant le module `notifications` ; pied de panneau « Voir toutes les notifications » vers `/notifications`, qui ferme le panneau ; temps réel interrompu : ligne d’alerte dans le panneau et pastille sur la cloche ; compteur orange `brand-500` cerclé de blanc quand `unread` > 0), menu utilisateur (avatar carré 40 px `rounded-xl` aux initiales, fond `brand-50`, bord `brand-200`, texte `brand-600`, nom et rôle dès 1024 px ; compte et déconnexion seulement : langue et thème vivent dans la pilule de préférences, au pied du menu latéral et en bas du tiroir sous 768 px, où le focus d’ouverture va à l’entrée active pour qu’Échap ferme le tiroir et non une infobulle). Fil d'Ariane + H1 par page. Squelettes, état vide avec action, boutons désactivés pendant l'envoi, confirmation avant de quitter un formulaire modifié (`UnsavedChangesGuard`), dates par `formatDate` / `formatDateTime` (heure de Tunisie). Propriétés logiques seulement.

### Tailles d'écran (ordinateur, tablette, mobile)

Chaque écran fonctionne à 1440, 768 et 375 px (règle du `CLAUDE.md` racine, guide UI/UX §5.2), vérifié par `pnpm e2e` :

| Largeur | Coquille | Listes (`DataTable`) |
| --- | --- | --- |
| < 768 px (mobile) | Menu en tiroir (`Sheet`), bouton « Ouvrir le menu » dans la seule barre collante | Cartes empilées (`mobileCard`) |
| 768–1023 px (tablette) | Barre latérale fixe de 256 px, réductible à 72 px | Cartes empilées : il reste moins de 770 px au tableau |
| ≥ 1024 px (ordinateur) | Barre latérale fixe, réductible à 72 px | Tableau, en-tête non collant (il défile avec la page) ; colonnes secondaires `hideBelow: 'xl'` (affichées dès 1280 px) |

- Toute liste passe par `DataTable` **avec** `mobileCard`. Une liste qui mène à une fiche passe `rowHref` **et** `rowLabel`, sans aucun lien dans les cellules : un simple clic n’importe où sur la ligne ouvre la fiche (Ctrl / ⌘ ou clic du milieu : nouvel onglet ; rien pendant une sélection de texte ; les boutons de la ligne, comme « Modifier », gardent leur propre clic) ; surlignage orange très clair au survol et au focus (`brand-50`, `brand-500/10` en sombre), chevron décoratif ajouté en fin de ligne par `DataTable` ; au clavier, la ligne est focalisable (Tab, puis Entrée ou Espace) et nommée par `rowLabel` (« Ouvrir le compte de … »). Appliqué à Comptes, Rôles, Agences, Circuits et à la recherche de délégations ; les délégations d’un gouvernorat n’ont pas de fiche (modification en fenêtre). Les tests de bout en bout trouvent la ligne par `rowLink` (`e2e/support/fixtures.ts`).
- Filtres en `flex-wrap` / `w-full sm:w-auto` ; colonnes `hideBelow` à `'xl'` seulement (le tableau ne s’affiche que dès 1024 px : `md` et `lg` n’auraient aucun effet) ; cibles tactiles de 44 px sous 768 px (`max-md:h-11`, `size-11 md:size-10`) ; boutons d’en-tête (recherche, cloche, Actions) en jetons du thème (`border-border`, `text-muted-foreground`, `hover:bg-muted`), jamais en couleurs Tailwind fixes ; boutons d'en-tête de page qui passent sous le titre sur mobile (`PageHeader`) ; fenêtres pleine largeur sur mobile, hauteur limitée à `90dvh` avec défilement interne (`Dialog` et `AlertDialog` de `@droppex/ui`).
- Jamais de largeur fixe en pixels qui dépasse 343 px (375 px moins les marges).

**Règle du compilateur React** (lint) : pas de `Date.now()` pendant le rendu (`useNow`, `deadlineIn` de `shared/hooks/use-now.ts`), pas de lecture de `ref` pendant le rendu, pas de `setState` direct dans un effet ; un fichier `.tsx` n'exporte que des composants.

### Langues (décision n° 45)

fr (par défaut), en. `shared/i18n.ts` crée l'instance i18next, mémorise la langue (`droppex.language`), met à jour `<html lang dir>` et le titre. **Aucun texte en dur** : `t('espace:clé')` dans les espaces `nav`, `ui`, `auth`, `account`, `home`, `access`, `geo`, `common`, `errors` de `packages/i18n` (clé ajoutée en fr, en **et** ar).

### Temps réel

`shared/realtime.ts` (socket.io-client, websocket seul) : ouvert après la connexion avec le jeton d'accès, mis à jour à chaque renouvellement, fermé à la déconnexion. Une reconnexion invalide toutes les requêtes. Un message ne porte qu'un identifiant, un état et une version : invalider la requête concernée et relire par l'API.

### Tests

Vitest + jsdom + Testing Library + MSW (`pnpm --filter @droppex/backoffice test`) : `src/**/*.spec.{ts,tsx}`. `test/render.tsx` (`renderRoutes`, `renderPage` avec un profil `makeMe`), `test/server.ts` (`api(path)`, `problem(status, code)` ; requête non simulée = erreur). Les noms de test commencent par la règle ou la décision (`Décision 50 garde-fou 1 : …`).

### Variables

`.env` de l'application (ignoré par git), modèle `.env.example`. Seules les `VITE_*` sont lues, figées dans le site à la construction : jamais de secret. Adresse de l'API dans `src/shared/config.ts` (`VITE_API_URL`, par défaut http://localhost:3000). L'API n'accepte que les sites de `WEB_ORIGINS` (CORS).

### Pas encore (pas d'API)

Journal d'audit, réglages (`settings`), liste des sessions d'un compte, archivage d'une agence, localités et codes postaux (question n° 34), connexion par matricule (question n° 31). Les postes du dépôt et les modules métier viendront avec leurs étapes (DAT §18).

## Cible (DAT §13)

Application séparée du portail : le code réservé au personnel n'est jamais envoyé aux clients ; domaine et cookie de session séparés.

**Bibliothèques** : en plus de celles en place, Recharts, MapLibre, sons pour les postes du dépôt.

**Fonctionnalités** (`src/features/`) : control-tower (M1), pickup-dispatch (M2.1), station-dock (M2.2), station-sorting (M2.3), runsheet-builder (M2.4), agency-monitor (M2.5), station-debrief-physical (M2.6), station-debrief-financial (M2.7), returns-preparation (M2.8), cash-days, finance (M3), fleet (M4), care (M5), access-crm (M6), hr (M7), tms-tools, admin.

**Postes du dépôt (quai, tri, débrief)** :
- 100 % clavier et douchette : champ de scan toujours actif, douchette lue comme un clavier terminé par Entrée, raccourcis F2/F3, aucune action à la souris.
- Panneau affiché en moins de 0,2 s : une seule requête `POST /hub/dock/scan`.
- Sons préchargés : bip court, double bip, sirène bloquante ; messages de tri dictés.
- Webcam pour la photo de rectification ; impression selon les imprimantes (AV-16 non tranché).

**Comportements communs** : identifiant anti-doublon sur les actions métier ; découpage du code par fonctionnalité (le paquet principal dépasse aujourd'hui 500 kB, toutes les traductions étant chargées d'avance).

## Où lire

- Technique : DAT §13, §8 (API), §10 (rôles et matrices de droits), §15 (performance).
- Métier (`docs/spec/`) : DS-07 Admin Hub & Finance (M1–M7), DS-08 Opérations Hub/Agences/Débrief, DS-02 TMS Core, DS-09 Flotte, DS-10 SAV. Glossaire : DS-01.
