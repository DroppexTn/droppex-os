# packages/api-client — CLAUDE.md

Client de l'API Droppex pour les sites web (DAT §13, §17) : fonctions, hooks TanStack Query et schémas Zod **générés par Orval** depuis le document OpenAPI de l'API. Voir aussi le `CLAUDE.md` racine.

## Chaîne de génération

1. `openapi.json` : copie du document OpenAPI de l'API, **versionnée**, seule entrée d'Orval. Jamais écrite à la main : `pnpm --filter @droppex/api openapi:export` la régénère (sans serveur lancé, clés triées). Le test d'intégration `apps/api/test/openapi-snapshot.int-spec.ts` échoue si elle n'est plus à jour : après toute route ou tout schéma changé dans l'API, relancer l'export.
2. `pnpm generate` (racine, par turbo) ou `pnpm --filter @droppex/api-client generate` : Orval (`orval.config.ts`) écrit `src/generated/` (ignoré par git, comme le client Prisma).
   - `endpoints/<tag>/` : fonctions et hooks `use…` (`useAuthProfile`, `useAdminUsersList`, `useCircuitsList`…) avec leurs clés de cache (`get…QueryKey`). Plus de version infinie : les listes se lisent par pages numérotées (`useAccountsList`, `useAdminUsersList` ; décision n° 96).
   - `model/` : types ; Orval les nomme d'après l'opération (`AdminUsersGet200`), d'où les noms lisibles de `src/types.ts` (`Me`, `AdminUser`, `Role`, `Branch`, `Circuit`, `ZoneSearchResult`…).
   - `zod/` : schémas Zod des entrées (`AdminUsersCreateBody`…), pour React Hook Form (règle d'or n° 8 : mêmes contraintes que le serveur).
3. turbo : `typecheck`, `test` et `build` dépendent de `generate` ; le Dockerfile web lance la génération avant la construction des sites.

## Exports

| Chemin | Contenu |
| --- | --- |
| `@droppex/api-client` | fonctions et hooks générés + types lisibles (`src/types.ts`, `PERMISSION_LEVELS`) |
| `@droppex/api-client/zod` | schémas Zod des requêtes |
| `@droppex/api-client/http` | `configureApiClient`, `customFetch`, `refreshOnce`, `ApiProblem`, `isApiProblem`, `parseRetryAfter`, anti-doublon (`IdempotencyAttempt`, `idempotent`, `newIdempotencyKey`, `isOutcomeUnknown`, `IDEMPOTENCY_HEADER`) |

## HTTP (`src/http/`)

- `configureApiClient({ baseUrl, getAccessToken, refreshSession, getLanguage, onSessionLost, clientApp })` (`clientApp: 'backoffice'` → en-tête `X-Droppex-Client`, décision n° 52) : appelé une fois par l'application (back-office : `shared/auth/session.ts`). Pas d'état de session dans ce paquet.
- `customFetch` (mutateur d'Orval) : ajoute `Authorization: Bearer`, `Accept-Language`, `credentials: 'include'` sur `/auth/*` seulement (cookie de renouvellement). Sur un **401** : un seul renouvellement partagé par toutes les requêtes en cours (`refreshOnce`), une seule reprise, puis `onSessionLost`. Corps `FormData` envoyé sans `Content-Type` JSON (le navigateur pose la limite `multipart`) ; réponse non JSON (image, PDF) rendue en `Blob`.
- `ApiProblem` : erreur lue depuis problem+json (`status`, `code`, `title`, `errors[]` par champ, `retryAfter` en secondes depuis `Retry-After`). Panne réseau → `NETWORK_ERROR` ; corps illisible (page HTML d’un proxy) → code du statut pour 413 (`PAYLOAD_TOO_LARGE`) et 415 (`UNSUPPORTED_MEDIA_TYPE`), sinon `UNKNOWN` (codes traduits dans `errors:codes`).
- Anti-doublon (`idempotency.ts`, DAT §12) : `accountsCreate(body, idempotent(attempt.key()))`, avec une `IdempotencyAttempt` par formulaire (`useState(() => new IdempotencyAttempt())`) et `attempt.settle(erreur?)` après la réponse. La clé (UUID v4 tiré par `crypto.getRandomValues`, `randomUUID` manquant hors HTTPS) est gardée tant que l'issue est inconnue (panne réseau, 5xx, `IDEMPOTENCY_REQUEST_IN_PROGRESS`) et remplacée après toute autre réponse. L'en-tête n'est pas un argument des fonctions générées (Orval ne génère pas les en-têtes) : il passe par les options de la requête.

## Règles

- Ne jamais modifier `src/generated/` ni `openapi.json` à la main ; corriger l'API (schémas Zod des routes) puis exporter et générer.
- Aucun texte d'interface ici ; les messages se traduisent dans l'application à partir du `code`.
- Commandes : `pnpm --filter @droppex/api-client generate`, `typecheck`, `lint`, `test` (Vitest : renouvellement unique, reprise, lecture de problem+json).
