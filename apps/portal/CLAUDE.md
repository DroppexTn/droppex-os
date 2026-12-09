# apps/portal — CLAUDE.md

Portail web des clients externes. Voir aussi le `CLAUDE.md` racine et `apps/backoffice/CLAUDE.md` (mêmes règles web).

## Aujourd'hui (squelette)

React + Vite, port 5173 (`src/main.tsx`, `src/App.tsx`). Pas de données, pas d'auth.

UI : composants et thème de `@droppex/ui` (voir [packages/ui/CLAUDE.md](../../packages/ui/CLAUDE.md)) ; Tailwind v4 par `@tailwindcss/vite`, alias `@` → `src/`. `src/App.tsx` n'est qu'une page de contrôle des composants, à remplacer par les vrais écrans. Pour ajouter un composant shadcn, le faire depuis `packages/ui`. Logo officiel : `DroppexLogo` de `@droppex/ui/components/droppex-logo` (en-tête), icône d’onglet `public/favicon.png` et `public/apple-touch-icon.png`, reprises telles quelles de droppex.com.

Langues (décision n° 45) : fr (par défaut), en, ar (droite à gauche). `src/shared/i18n.ts` crée l'instance i18next (`i18nOptions` de `@droppex/i18n`), lit et mémorise la langue dans `localStorage` (`droppex.language`), met à jour `<html lang dir>` et le titre de l'onglet ; `src/shared/language-switcher.tsx` propose les langues de l'application. **Aucun texte en dur** : `useTranslation()` et `t('espace:clé')`, `<Trans>` pour un texte mêlé de balises, traductions dans `packages/i18n`. Erreurs du serveur : traduire `errors:codes.<code>`. Après la connexion (écrans à venir) : relire la langue du profil (`GET /me`) et l'envoyer au changement (`PATCH /me/locale`).

Temps réel : `src/shared/realtime.ts` (socket.io-client, websocket seul, `autoConnect: false`). Ouvrir avec `realtime.connect()` seulement après la connexion de l'utilisateur ; le serveur refuse tout client non identifié (`AUTH_REQUIRED`). Un message ne porte qu'un identifiant, un état et une version : invalider la requête TanStack Query concernée et recharger par l'API ; tout recharger à la reconnexion. Adresse : `VITE_API_URL` (par défaut http://localhost:3000).

Contrôle de la communication avec l'API : `src/shared/api-status.tsx` (carte affichée sur la page de contrôle) appelle `GET /health` par `src/shared/api-health.ts` (`fetch` écrit à la main et type recopié, **provisoires** : TanStack Query + client Orval et `packages/contracts` les remplaceront). L'API n'accepte que les sites de `WEB_ORIGINS` (CORS).

Variables : `.env` de l'application (ignoré par git), modèle `.env.example`. Seules les `VITE_*` sont lues, figées dans le site à la construction : jamais de secret. Adresse de l'API centralisée dans `src/shared/config.ts`.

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

Filtres dans l'adresse de la page. Organisation par `src/features/<fonctionnalité>/` (dashboard, parcel-create, parcels, pickup-request, inbound-returns, imports, bank, complaints, live-rescue, team, shops, office-counter, office-cash, downloads, settings) ; une fonctionnalité n'importe jamais l'intérieur d'une autre (le commun va dans `src/shared/` ou `packages/ui`).

**Comportements communs** : erreurs traduites depuis le code du serveur ; squelettes de chargement ; listes vides avec action suivante ; boutons désactivés pendant l'envoi ; identifiant anti-doublon sur chaque action importante ; les droits cachent ce qui n'est pas permis mais **le serveur reste seul juge**.

## Où lire

- Technique : DAT §13 (arborescence complète), §8 (API), §10 (droits).
- Métier : DS-03 Dropship Lite, DS-04 Pro Sender, DS-05 Droppex Office (`docs/spec/`). Glossaire : DS-01.
