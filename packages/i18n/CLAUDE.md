# packages/i18n — CLAUDE.md

Traductions et formats partagés (DAT §13, §17 ; décision n° 45 de `docs/open-questions.md`). Voir aussi le `CLAUDE.md` racine et le guide UI/UX (§8 formats, §9 langues).

## Langues (décision n° 45)

| Application | Langues | Défaut |
| --- | --- | --- |
| portal | fr, en, ar (droite à gauche) | fr |
| backoffice | fr, en | fr |
| driver | fr, en | fr (toujours au premier lancement, jamais la langue du téléphone) |

`src/languages.ts` : `LANGUAGES`, `APP_LANGUAGES`, `pickLanguage(app, stockée)` (langue permise pour l'application, sinon fr), `dir(lang)`, `LANGUAGE_STORAGE_KEY` (`droppex.language`).

## Traductions

- `src/locales/<langue>/<espace>.json` : `common`, `health`, `errors` (`codes.<CODE_SERVEUR>`, `password.<VIOLATION>`, `validation.<code Zod>`) ; écrans du back-office : `nav`, `ui` (états et actions communs), `auth`, `account`, `home`, `access` (dont `features.<fonction>` : libellé de chaque fonction de droit, points du code remplacés par `_`), `geo` (dont `picker.*` : choix du gouvernorat puis de la délégation), `accounts` (comptes clients) ; portail : `portal` (formulation propre au portail : connexion, tableau de bord, Mon compte ; les autres espaces du back-office sont réutilisés tels quels).
- **Le français fait foi.** L'anglais et l'arabe sont à relire par Droppex (question n° 46).
- Messages envoyés aux clients (SMS, WhatsApp, e-mails, PDF, Excel) : en français par défaut (décision n° 47) ; modèles par code de message, pour ajouter d'autres langues plus tard.
- Les codes métier des cahiers (EXCR, CHQ_AGENCE, RG-…) ne se traduisent jamais.
- Toute clé ajoutée en fr l'est aussi en en et ar : le test `src/i18n.spec.ts` refuse une clé manquante ou vide.
- Tout nouveau code d'erreur du serveur (`new DomainError('CODE', …)`) a sa traduction dans `errors.codes` : un test de l'API le vérifie (`apps/api/src/core/i18n/locale.spec.ts`). L'API lit `errors.json` à l'exécution (titres traduits selon `Accept-Language`).
- Pluriels par i18next (`_one`, `_other`), jamais `+ "s"`. Le test exige les mêmes clés dans les trois langues : l’arabe n’a donc que `_one` et `_other` (i18next se replie sur `_other` pour ses autres formes).

## Lexique (garder les mêmes mots partout)

| Français (cahiers) | English | العربية |
| --- | --- | --- |
| agence | branch | وكالة |
| circuit | circuit | مسار |
| livreur | driver | الموزّع |
| droits | permissions | صلاحيات |
| identifiant | username | المعرّف |
| se reconnecter | sign in again | أعد تسجيل الدخول |
| fenêtre (jamais « modale ») | dialog | نافذة |
| notification (jamais « toast ») | notification | إشعار |

Style : en français, infinitif pour les consignes (« réessayer plus tard »), apostrophe typographique `’`, espace insécable avant `:` (` `). Aucune valeur paramétrable écrite dans un texte (longueur minimale, délais…) : la passer en interpolation `{{valeur}}`.

## Utilisation

Le paquet ne dépend pas d'i18next à l'exécution : chaque application crée son instance avec **son** i18next (une seule copie par application) :

```ts
import { i18nOptions, pickLanguage } from '@droppex/i18n'
export const i18n = i18next.createInstance().use(initReactI18next)
void i18n.init(i18nOptions('portal', pickLanguage('portal', stockée)))
```

Formats (`src/format.ts`) : `formatAmount(millimes, lang)` (« 1 420,000 DT », calcul sur l'entier, jamais de nombre à virgule), `formatDate`, `formatDateTime` (heure de Tunisie, chiffres latins dans toutes les langues), `currencyLabel(lang)` (« DT », suffixe des champs de montant), `isoDateInTunis(date)` (`AAAA-MM-JJ` du jour à Tunis, pour comparer à un champ date).

## Règles

- TypeScript pur, sans DOM ni React Native (utilisé par Vite, Metro et l'API) ; imports relatifs **sans** extension (Metro).
- Pas d'étape de build : `exports` pointe vers les sources. Les Dockerfiles copient ce paquet (`apps/api/Dockerfile`, `infra/docker/web.Dockerfile`).
- Commandes : `pnpm --filter @droppex/i18n test`, `typecheck`, `lint`.
