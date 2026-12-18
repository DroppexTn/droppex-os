# apps/portal — CLAUDE.md

Portail web des clients externes : marchands **Dropship Lite** et **Pro Sender** (et leurs équipes), gérants et agents de **Droppex Office**. Voir aussi le `CLAUDE.md` racine, `apps/backoffice/CLAUDE.md` (mêmes règles web, dont il reprend le code) et le [guide UI/UX](../../docs/ui-ux/README.md) (§5.1 « Coquille du portail »).

## Aujourd'hui (étape 0 : coquille, connexion, tableau de bord « bientôt disponible », Mon compte)

React + Vite, port 5173. Le code vient du back-office, **recopié puis adapté au client** (choix du maître d'ouvrage le 18/12/2026 : pas de paquet partagé pour l'instant ; la mise en commun viendra quand les deux sites auront assez de recul). Une correction faite d'un côté se reporte de l'autre.

### Organisation de `src/`

```
app/        providers.tsx · router.tsx · session-gate.tsx · route-error.tsx
            layouts/ (app-shell, auth-layout, auth-panel, brand, sidebar-nav, sidebar-footer, sidebar-toggle,
            navigation.ts, global-search, notifications, user-menu, lock-button)
shared/     api/ (queryClient) · auth/ (session, session-store, use-me, require-auth, redirect)
            screen-lock/ (décision n° 101, clés `droppex.portal.lock`, `lock-ended`, `activity`)
            components/ (PageHeader, états, Field, FormSection, PasswordInput, PinInput, SubmitButton, Hint,
            PreferencesPill, StatusPill, MfaStatus…) · forms/ · hooks/ · stores/preferences.ts (`droppex.portal.preferences`)
            errors.ts · format.ts · keyboard.ts · i18n.ts · realtime.ts · config.ts
features/   auth · home · account · notifications
test/       setup.ts · server.ts (MSW) · fixtures.ts (`makeMe` : propriétaire MERCHANT, rôle Marchand Lite) · render.tsx
```

Une fonctionnalité n'importe jamais l'intérieur d'une autre ; ce qui sert à plusieurs remonte dans `shared/`. Les futures fonctionnalités (DAT §13 : dashboard, parcel-create, parcels, pickup-request, inbound-returns, imports, bank, complaints, live-rescue, team, shops, office-counter, office-cash, downloads, settings) viendront ici, gardées par les droits **et l'offre**.

### Données et session

Identiques au back-office (client généré `@droppex/api-client`, TanStack Query, Zustand pour les réglages locaux seulement, jeton d'accès en mémoire + cookie `HttpOnly`), avec ces différences :

- `configureApiClient` est appelé **sans** `clientApp` : l'API voit l'application `web` (portail, `client-apps.ts`) et pose le cookie `droppex_refresh` (décision n° 52).
- **Clients seulement** : après `GET /me`, `startSession` ferme la session d'un compte dont l'audience n'est ni `MERCHANT` ni `OFFICE` (avis `CLIENTS_ONLY`, « Espace réservé aux clients Droppex »). Le serveur accepte encore ces comptes sur le portail : **question n° 103**.
- Connexion par e-mail ou téléphone 1 (8 chiffres) + mot de passe provisoire reçu du commercial (décisions n° 70, 98, 100), puis code par e-mail si la 2FA du compte est activée (décision n° 48). Mot de passe oublié : « contactez votre commercial » (nouveaux accès depuis la fiche du compte, décision n° 70).
- Langue : fr (défaut), en, **ar** (droite à gauche, décision n° 45) ; celle du profil (`me.locale`) s'applique, le changement part par `PATCH /me/locale`. Les textes propres au portail vivent dans l'espace `portal` de `packages/i18n` ; les espaces `nav`, `auth`, `account`, `lock`, `home`, `ui`, `common`, `errors` sont réutilisés tels quels.
- Pas de droits ni de périmètre dans l'interface pour l'instant (`permissions/`, `ScopeSummary` non repris) : rien à masquer tant qu'il n'y a qu'un écran. `GET /me` porte le compte client du marchand (`me.account` : raison sociale et offre, port `CLIENT_ACCOUNT_SUMMARY` fourni par `accounts`) : pastille d'offre `OfferPill` (Dropship Lite ou Pro Sender, même aspect que le back-office) et raison sociale à côté du titre du tableau de bord et dans l'identité de Mon compte.

### Écrans

| Route | Contenu |
| --- | --- |
| `/login`, `/login/verify` | Même écran que le back-office (identifiant, mot de passe, code à 6 chiffres, pilule langue + thème en en-tête, panneau de marque dès 1024 px), textes client : badge « Espace client », promesse (colis suivis, retours et virements, 24 gouvernorats), « Connexion sécurisée, code par e-mail si activé » |
| `/` | Tableau de bord : salutation par le prénom, pastille de l'offre et raison sociale du compte à côté du titre, carte « Bientôt disponible » (en attente des compteurs de DS-03 §3, DAT §18) avec le lien « Gérer mon compte », puis « Ce qui vous attend » : les **10 menus Lite de DS-03 §2** (Tableau de bord, Créer un colis, Gestion des colis, Suivi des échanges, Mes retours, Importation Excel, Bank et virements, Plaintes et suivi, Centre de téléchargement, Paramètres) en tuiles **informatives** (`<li>`, pastille « À venir », bordure en pointillé, ni lien ni bouton ni survol : rien ne passe pour un écran déjà ouvert) |
| `/notifications` | Comme le back-office (états vides en attendant le module `notifications`) |
| `/account` | Mon compte : identité en lecture (nom, e-mail, téléphone, compte client et offre, **rôle**, 2FA ; pas de périmètre ; « gérées par Droppex, contactez votre commercial »), verrouillage de l'écran (décision n° 101, même carte que le back-office), mot de passe (toutes les sessions fermées ensuite), langue fr / en / ar en dernier |

Coquille (guide §5.1–5.2) : barre latérale 256 px réductible à 72 px, tiroir sous 768 px, en-tête 64 px avec palette `Ctrl+K` / `/` (Tableau de bord, Mon compte, Notifications, `paletteGroups()` de `navigation.ts`, et « Verrouiller l'écran » si activé ; la recherche de colis S…, nom, téléphone viendra avec `shipments`), cloche, bouton de verrouillage, menu utilisateur (nom et rôle ; Mon compte, Verrouiller, Se déconnecter) ; pied de barre : pilule langue (fr / en / ar) + thème et réduction. Menu : « Tableau de bord » seul (les 10 menus Lite, puis ceux de DS-04 et DS-05, y entreront avec leurs modules). Infobulles : toujours `Hint`. Trois tailles (1440, 768, 375 px), clair et sombre, arabe de droite à gauche (propriétés logiques seulement).

**Pas encore** (laissé de côté volontairement) : bouton « + Créer colis » de l'en-tête (module `parcel-create`), bouton « Passage au Pro Sender » (AV-34, question n° 20), sélecteur de sous-compte (DS-04 §10), fiche complète du compte et RIB dans le profil (module `accounts` côté portail, question n° 91), RG-LITE-15J (question n° 77), recherche de colis.

### Tests

- Vitest + jsdom + Testing Library + MSW (`pnpm --filter @droppex/portal test`) : `src/**/*.spec.{ts,tsx}` (connexion et garde d'audience, tableau de bord, Mon compte, verrouillage, pied de barre). Noms commençant par la règle ou la décision.
- Bout en bout : `e2e/tests/portal.spec.ts`, projets `portal-desktop|tablet|mobile` de `pnpm e2e` (compte client créé par l'API avec ses accès copiés, `createClientAccount` de `e2e/support/api.ts`).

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
