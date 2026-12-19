# e2e — CLAUDE.md

Tests de bout en bout (DAT §17, §19 « Parcours web ») : **Playwright**, Chromium, back-office et portail. Maestro (application Livreur) viendra ici plus tard. Voir aussi le `CLAUDE.md` racine.

## Lancer

`pnpm infra:up` puis `pnpm e2e` (racine) ; rapport : `pnpm --filter @droppex/e2e e2e:report` ; un seul fichier ou une seule taille : `pnpm --filter @droppex/e2e e2e tests/users.spec.ts --project=mobile`. Traces et captures d'échec : dossier temporaire du système (`<tmp>/droppex-e2e/test-results`, hors OneDrive), reprises par le rapport HTML.

## Environnement à part (jamais les données de développement)

`playwright.config.ts` lance trois serveurs :

1. `scripts/start-api.ts` : lit `infra/docker/.env` sans rien afficher, puis **recrée** la base `<base>_e2e` (garde-fou : nom en `_e2e` seulement), vide la base Redis n° 2, applique les migrations, charge le seed (mot de passe `Admin123??`), crée les comptes de test par l'outil `user:create` (admin, Chef Dépôt, Commercial et Livreur du hub SOUSSE, comptes à code et en libre-service : le seed ne crée que `admin@droppex.com`, décision n° 95) et relève `identity.login_ip_per_minute` (paramètre, base de test seulement). L'API est compilée dans `apps/api/dist-e2e` (le `nest start --watch` du développement réécrit `dist/`) et écoute sur le port 3100. Un worker limité aux files `events` et `documents` (`WORKER_QUEUES=events,documents`) tourne à côté, sur les mêmes base et Redis : les messages temps réel (outbox, DAT §9) arrivent aux écrans testés et les PDF des bordereaux sont produits (Chromium de Playwright). Pour attendre la connexion temps réel, attendre la cloche nommée exactement « Notifications » (sans « interrompues »).
2. Le back-office **construit** (`vite build --outDir dist-e2e`, comme en production) et servi par `vite preview` sur le port 5184, avec `VITE_API_URL` vers l'API de test et `VITE_PORTAL_URL` vers le portail de test.
3. Le portail des clients, construit et servi de la même façon sur le port 5183 (`PORTAL_URL`) ; l'API l'autorise (`WEB_ORIGINS`) et y fait pointer le lien des e-mails d'accès (`PORTAL_URL`).

Les codes de connexion sont lus dans Mailpit (http://localhost:8025, `lastMfaCode`). Ports et comptes : `support/env.ts`.

## Trois tailles d'écran

Projets `desktop` (1440 × 900), `tablet` (768 × 1024, tactile) et `mobile` (375 × 812, tactile) pour le back-office, et `portal-desktop`, `portal-tablet`, `portal-mobile` (mêmes tailles, `baseURL` du portail) pour les fichiers `tests/portal*.spec.ts` : **chaque test tourne aux trois tailles**, en parallèle. `viewportName(testInfo)` donne la taille sans le préfixe `portal-`. Les données créées portent `uniqueSuffix(testInfo)` ; un compte qui change de langue ou de mot de passe, et chaque compte à code, existe en un exemplaire par taille (`selfServiceAccount`, `mfaAccount`).

## Outils (`support/fixtures.ts`)

- `test` : échoue sur toute erreur JavaScript de la page ou tout `console.error` (sauf les réponses 4xx attendues de l'API).
- `signIn`, `submitLogin`, `navigate` (barre latérale ou tiroir sous 768 px, fermé après navigation) ; mêmes libellés dans les deux sites.
- `support/api.ts` : données créées par l'API avec la session de l'admin (`adminApi`) ; `createClientAccount(request, testInfo, { businessName, offer?, … })` crée un compte client Lite, ou Pro avec `offer: 'PRO'` (hub SOUSSE, image de CIN, accès **copiés**) et renvoie le mot de passe provisoire du propriétaire, pour les tests du portail (décisions n° 70 et 98) et les listes de comptes ; `ownerApi(request, client)` ouvre la session du propriétaire sur le portail, `createShop(request, client, nom, { withLogo? })` crée une boutique au nom du gérant, avec un logo si demandé (décisions n° 104 et 108 : le personnel ne fait que lire) et `createTeamMember(request, testInfo, client, { displayName, profile?, subAccountIds? })` un collaborateur aux accès copiés (décision n° 106), pour le connecter au portail ou remplir l’onglet « Équipe » ; `createParcel(request, client, { recipientName, phone1, cartonsCount? })` un brouillon EXCR vers Sousse (décision n° 110).
- `expectScreen(page, titre)` : H1 visible, **aucun défilement horizontal** de la page, **aucun tableau plus large que son cadre**.
- `capture(page, testInfo, nom)` : capture pleine page dans `screenshots/<taille>/` (ignoré par git), à relire après un changement de mise en page.
- Sélecteurs par rôle et nom accessible (`getByRole('textbox', { name })`, pas `getByLabel` : l'astérisque des champs obligatoires fait partie du libellé). Les lignes s'ouvrent par un lien qui contient leur nom (tableau ou carte).

## Règles

- Tout nouvel écran ou parcours du back-office ou du portail a son test ici ; les noms de test commencent par la règle ou la décision (`décision n° 52 : …`).
- Jamais de `waitForTimeout` pour attendre des données : attendre un élément ou une notification.
