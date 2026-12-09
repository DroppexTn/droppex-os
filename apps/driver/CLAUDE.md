# apps/driver — CLAUDE.md

Application mobile Livreur, React Native + Expo, Android en priorité. Voir aussi le `CLAUDE.md` racine.

## Aujourd'hui (squelette)

Expo SDK 58 + Expo Router (`app/_layout.tsx`, `app/index.tsx`). Lancement : `pnpm dev:driver`. Identifiant `com.droppex.driver` définitif (décision n° 1, enregistré dans Firebase).

UI (décision n° 11 de `docs/open-questions.md`) : **Uniwind** (Tailwind v4 pour React Native) + composants **react-native-reusables** (le « shadcn » de React Native, copiés dans `src/components/ui/` : text, button, card, badge, input, label, separator, skeleton, switch, alert, icon).
- Thème : `global.css` (racine de l'app), **mêmes valeurs que `packages/ui/src/styles/globals.css`** (à modifier ensemble) ; jetons en `@layer theme` / `@variant light|dark`. Mode clair forcé au démarrage (`Uniwind.setTheme('light')` dans `app/_layout.tsx`, guide UI/UX §3.7).
- `metro.config.js` : `withUniwindConfig` toujours en dernier (enveloppe externe). Types des classes générés par Metro dans `src/uniwind-types.d.ts` (versionné, ne pas modifier). Relancer Metro avec `--clear` après un changement de `global.css` ou de `metro.config.js`.
- Polices Inter (400 à 700) et JetBrains Mono (400 à 600), embarquées par le plugin `expo-font` de `app.json` (fichiers de `@expo-google-fonts/*`, aucun téléchargement) : **visibles seulement après recompilation de l'app** (`android:run` ou `android:dev-build`) ; avant, police système. `Text` applique `font-sans` ; `font-semibold` choisit le bon fichier.
- Règles des composants (guide §5.5) : cibles tactiles **48 dp minimum** (`Button` 48 dp, `lg` 56 dp, `sm` 40 dp + `hitSlop`) ; état appuyé visible (`active:`) ; contours `border-input` à 3:1 ; texte toujours dans `<Text>` (le style hérite par `TextClassContext`) ; icônes par `<Icon as={…} />` (lucide-react-native) ; **jamais de couleur en dur ni de `StyleSheet` avec des couleurs**. Uniwind gratuit ne gère pas `group-*`, `hover:`, `placeholder:` hors `TextInput`, `before:`/`after:`.
- Ajouter un composant : la CLI shadcn échoue ici (`npx` cassé) ; copier le fichier du registre `https://reactnativereusables.com/r/uniwind/<nom>.json` dans `src/components/ui/`, remplacer `@/registry/uniwind/` par `@/`, installer ses `dependencies` avec `pnpm exec expo install`, puis l'adapter aux règles ci-dessus. `@/` = `src/` (`tsconfig.json`).

Langues (décision n° 45) : fr (par défaut), en. `src/i18n.ts` crée l'instance i18next (`i18nOptions` de `@droppex/i18n`) **en français au premier lancement** (jamais la langue du téléphone), puis `restoreLanguage()` (appelé par `app/_layout.tsx`) applique la langue mémorisée par `@react-native-async-storage/async-storage` (`droppex.language`) ; `src/components/language-switcher.tsx` sur l'accueil. Aucun texte en dur : `useTranslation()` ; le canal de notifications prend la langue choisie. Après la connexion : suivre aussi le profil (`GET /me`, `PATCH /me/locale`).

Temps réel : `src/realtime.ts` (socket.io-client, websocket seul, `autoConnect: false`), ouvert seulement après la connexion du livreur. Adresse : `EXPO_PUBLIC_API_URL`, sinon la machine qui sert Metro, port 3000. Un message manqué est rattrapé par la synchronisation (DAT §9, §14).

Adresse de l'API centralisée dans `src/config.ts` (`API_URL`). Variables : `apps/driver/.env` (ignoré par git), modèle `.env.example` ; seules les `EXPO_PUBLIC_*` sont lues, figées dans l'application : jamais de secret. Relancer Metro après un changement.

Contrôle de la communication avec l'API : l'écran d'accueil provisoire (`app/index.tsx`) appelle `GET /health` par `src/api-health.ts`. Exception du squelette à la règle « aucun appel serveur direct depuis un écran » (DAT §14) : à retirer avec les vrais écrans. Sur téléphone réel : même Wi-Fi que le PC et port 3000 ouvert dans le pare-feu Windows.

Notifications FCM : `src/push.ts` (`registerForPush()` crée le canal `urgent`, demande l'autorisation, renvoie le jeton FCM), à appeler après la connexion ; l'envoi du jeton à l'API viendra avec le module `notifications`. **Ne marche pas dans Expo Go** : build de développement (`pnpm --filter @droppex/driver android:run` en local, ou `android:dev-build` avec EAS). Demande `google-services.json` (versionné : ce n'est pas un secret). La clé privée du compte de service Firebase reste hors du dépôt (`*firebase-adminsdk*.json` ignoré).

## Cible (DAT §14)

**Principe** : chaque geste du livreur est d'abord enregistré sur le téléphone, dans une base chiffrée (expo-sqlite + SQLCipher, clé dans expo-secure-store), puis envoyé au serveur dès que le réseau le permet. Le serveur revérifie chaque action.

- **Aucun appel serveur direct depuis un écran** : chaque geste devient une action en file (ajout seulement) avec identifiant unique, heure du téléphone, position GPS et photos liées ; l'écran se met à jour immédiatement, même sans réseau.
- **Synchronisation** dès le retour du réseau et toutes les 30 s (`POST /driver/sync`) : envoi des actions, résultat de chacune, changements venus du serveur. Conflits affichés au livreur et transmis au Chef Dépôt.
- **Urgences** (STOP LIVRAISON, COD modifié, nouveau Pick-up) : Socket.IO si l'app est ouverte, FCM sinon, revérifiées à chaque synchronisation.
- **Contrôles sur le téléphone, revérifiés par le serveur** : kilométrage ≥ dernier connu (RG-CARB-01) ; alerte multi-cartons au chargement ; échange impossible sans scan E… et photo (OP-13) ; « Retourné dépôt » grisé sans appel depuis l'app ou deux tentatives, motif obligatoire (AV-09) ; alerte à plus de 1 km de la délégation (AV-10) ; code à 5 lettres pour REX ; STOP LIVRAISON désactive la livraison (RG-SAV-ANNL) ; bandeau jaune si COD modifié.
- **Aucune décision métier sur l'heure du téléphone seule** ; photos compressées (~200 Ko), chiffrées jusqu'à l'envoi direct vers S3 ; GPS toutes les 20 s, pause après 5 min d'arrêt ; base locale effacée à la déconnexion.

**Écrans** : Morning Start (véhicule, kilométrage, Scan-to-Van), carte et liste (pins bleus / orange / violets), fiche colis (Smart Action Screen, 5 actions), Pick-up, caisse, Fast-Pass Débrief, performance. Arborescence cible : DAT §14.

## Où lire

- Technique : DAT §14, §12 « Actions hors réseau et conflits », §9 (temps réel).
- Métier : DS-06 Application Livreur (`docs/spec/`) ; débrief : DS-08 §7 ; glossaire : DS-01.
