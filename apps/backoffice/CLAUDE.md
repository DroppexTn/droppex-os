# apps/backoffice — CLAUDE.md

Back-office web du personnel (siège et agences) et postes du dépôt. Voir aussi le `CLAUDE.md` racine.

## Aujourd'hui (squelette)

React + Vite, port 5174 (`src/main.tsx`, `src/App.tsx`). Pas de données, pas d'auth.

UI : composants et thème de `@droppex/ui` (voir [packages/ui/CLAUDE.md](../../packages/ui/CLAUDE.md)) ; Tailwind v4 par `@tailwindcss/vite`, alias `@` → `src/`. `src/App.tsx` n'est qu'une page de contrôle des composants, à remplacer par les vrais écrans. Pour ajouter un composant shadcn, le faire depuis `packages/ui`.

Langues (décision n° 45) : fr (par défaut), en. `src/shared/i18n.ts` crée l'instance i18next (`i18nOptions` de `@droppex/i18n`), lit et mémorise la langue dans `localStorage` (`droppex.language`), met à jour `<html lang dir>` et le titre de l'onglet ; `src/shared/language-switcher.tsx` propose les langues de l'application. **Aucun texte en dur** : `useTranslation()` et `t('espace:clé')`, `<Trans>` pour un texte mêlé de balises, traductions dans `packages/i18n`. Erreurs du serveur : traduire `errors:codes.<code>`. Après la connexion (écrans à venir) : relire la langue du profil (`GET /me`) et l'envoyer au changement (`PATCH /me/locale`).

Temps réel : `src/shared/realtime.ts` (socket.io-client, websocket seul, `autoConnect: false`). Ouvrir avec `realtime.connect()` seulement après la connexion de l'utilisateur ; le serveur refuse tout client non identifié (`AUTH_REQUIRED`). Un message ne porte qu'un identifiant, un état et une version : invalider la requête TanStack Query concernée et recharger par l'API ; tout recharger à la reconnexion. Adresse : `VITE_API_URL` (par défaut http://localhost:3000).

Contrôle de la communication avec l'API : `src/shared/api-status.tsx` (carte affichée sur la page de contrôle) appelle `GET /health` par `src/shared/api-health.ts` (`fetch` écrit à la main et type recopié, **provisoires** : TanStack Query + client Orval et `packages/contracts` les remplaceront). L'API n'accepte que les sites de `WEB_ORIGINS` (CORS).

Variables : `.env` de l'application (ignoré par git), modèle `.env.example`. Seules les `VITE_*` sont lues, figées dans le site à la construction : jamais de secret. Adresse de l'API centralisée dans `src/shared/config.ts`.

## Cible (DAT §13)

Application séparée du portail : le code réservé au personnel n'est jamais envoyé aux clients ; domaine et cookie de session séparés.

**Bibliothèques** : mêmes rôles que le portail (voir `apps/portal/CLAUDE.md`) — TanStack Query + client généré pour toutes les données serveur, Zustand pour les réglages locaux (agence active, volume des sons, saisie au poste de scan), React Hook Form + Zod, TanStack Table côté serveur, React Router gardé par droits, Socket.IO pour rafraîchir et déclencher les sons, Recharts, MapLibre, i18next (aucun texte en dur).

**Fonctionnalités** (`src/features/`) : control-tower (M1), pickup-dispatch (M2.1), station-dock (M2.2), station-sorting (M2.3), runsheet-builder (M2.4), agency-monitor (M2.5), station-debrief-physical (M2.6), station-debrief-financial (M2.7), returns-preparation (M2.8), cash-days, finance (M3), fleet (M4), care (M5), access-crm (M6), hr (M7), tms-tools, admin. Une fonctionnalité n'importe jamais l'intérieur d'une autre.

**Postes du dépôt (quai, tri, débrief)** :
- 100 % clavier et douchette : champ de scan toujours actif, douchette lue comme un clavier terminé par Entrée, raccourcis F2/F3, aucune action à la souris.
- Panneau affiché en moins de 0,2 s : une seule requête `POST /hub/dock/scan`.
- Sons préchargés : bip court, double bip, sirène bloquante ; messages de tri dictés.
- Webcam pour la photo de rectification ; impression selon les imprimantes (AV-16 non tranché).

**Comportements communs** : erreurs traduites depuis le code du serveur ; squelettes de chargement ; boutons désactivés pendant l'envoi ; identifiant anti-doublon ; le serveur reste seul juge des droits.

## Où lire

- Technique : DAT §13, §8 (API), §10 (rôles et matrices de droits), §15 (performance).
- Métier (`docs/spec/`) : DS-07 Admin Hub & Finance (M1–M7), DS-08 Opérations Hub/Agences/Débrief, DS-02 TMS Core, DS-09 Flotte, DS-10 SAV. Glossaire : DS-01.
