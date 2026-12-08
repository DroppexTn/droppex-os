# Questions ouvertes

Toute question métier ou produit non tranchée est notée ici au lieu d'être inventée dans le code.

Les 54 points recensés par le cahier technique (OP-01 à OP-21 et AV-01 à AV-33, avec l'étape qu'ils bloquent et une éventuelle proposition par défaut) sont listés dans [technical/cahier-technique-v5.md](technical/cahier-technique-v5.md) §20. Ils restent ouverts tant qu'aucune décision n'est consignée ci-dessous ; une proposition par défaut n'est pas une décision.

## Ouvertes

Priorité : **Structurante** = touche le modèle de données, la machine à états, l'argent, les droits ou l'architecture (coûteux à défaire) ; à trancher en premier. **Normale** = le reste. Les questions structurantes sont listées en tête.

| # | Priorité | Sujet | Question |
| - | -------- | ----- | -------- |
| 2 | Normale | Documentation | Le cahier *Iberis HR x Droppex* cité par DS-07 Module 7 (paie, voir AV-26) manque. |

## Décidées

| # | Sujet | Décision | Date |
| - | ----- | -------- | ---- |
| 1 | App Livreur | Identifiant Android / iOS **`com.droppex.driver`, définitif** (nom enregistré dans Firebase pour FCM, `apps/driver/app.json`). | 07/12/2026 |
| 2a | Documentation | *Cahier des Charges Technique Unifié V5.0* : le cahier technique (`docs/technical/cahier-technique-v5.md`) en tient lieu ; il est rédigé à partir de lui et le compare aux 10 cahiers DS-01 à DS-10 (`docs/spec/`). Les renvois « §x.y » se retrouvent dans le SFD concerné grâce à [spec/README.md](spec/README.md). Reste ouvert : le cahier Iberis HR (n° 2). | 08/12/2026 |
| 3 | Outillage | Lint : **passer à ESLint (avec règle de frontières des modules) + Prettier**, comme prévu par le cahier technique §4 et §17 ; oxlint retiré, migration faite le 08/12/2026. | 08/12/2026 |
| 4 | Outillage | Prisma **7**, version exacte `7.10.1` pour `prisma` et `@prisma/client`, sans `^` (l'étiquette `latest` de npm désigne une préversion de la 8). Confirmé officiellement le 08/12/2026. À revoir quand Prisma 8 sera stable. | 07/12/2026 |
| 5 | Sécurité | Page OpenAPI (Swagger) **publique dans tous les environnements** (`/docs`, `/docs-json`) tant que l'authentification n'existe pas ; ensuite réservée au personnel technique (cahier technique §8, §10). Confirmé le 08/12/2026. | 07/12/2026 |
| 6 | UI/UX | Orange de marque officiel : **`#EF6824`**, mesuré sur le logo officiel (aplat, sans dégradé). Les valeurs des maquettes (`#F27420`, `#FF7D26 → #EA5D06`, `#FF6B00`) sont abandonnées. Les fichiers vectoriels du logo restent à fournir. | 08/12/2026 |
| 7 | UI/UX | Bouton principal : texte blanc sur `#EF6824` = 3,15:1, sous le minimum WCAG AA (4,5:1). **Mode clair** : fond `brand-700` `#C2410C` (texte blanc 5,18:1), survol `brand-800`. **Mode sombre** : fond `#EF6824`, texte sombre `#0B0F17` (6,10:1). `#EF6824` reste pour le logo, les illustrations et les éléments non textuels (≥ 3:1 sur blanc). | 08/12/2026 |
| 8 | UI/UX | Couleurs des états : **les SFD font foi** ; seules sont imposées PRTR/RTRN orange, REX vert (DS-03 §6.1), plaintes jaune / bleu / vert (DS-03 §8.1) et les autres couleurs citées par les SFD (guide UI/UX §3.3). Les maquettes ne servent que d'inspiration ; les autres couleurs du guide sont un choix de présentation, sans valeur métier, modifiable. | 08/12/2026 |
| 9 | UI/UX | Polices : **Inter** (interface) et **JetBrains Mono** (références, montants), auto-hébergées via les paquets `@fontsource-variable/inter` et `@fontsource-variable/jetbrains-mono` (aucun appel à Google Fonts). Police arabe (**Noto Sans Arabic**) ajoutée seulement si l'arabe est retenu (AV-02). | 08/12/2026 |
| 10 | Produit | Les maquettes (`docs/ui-ux/`) ne servent que d'inspiration ; **les SFD font foi**. Les fonctions absentes des SFD (wallet et cartes « Droppex Pay », virement express « Fast-Cash », score COD en pourcentage, interface en anglais) **ne sont pas développées**. | 08/12/2026 |
| 11 | App Livreur | Bibliothèque d'interface (non fixée par le cahier technique §4, §14) : **Uniwind** (Tailwind v4 pour React Native) + composants **react-native-reusables**, avec le même thème que les sites web. Écartés : NativeWind v5 (encore en version candidate), StyleSheet et composants maison. | 08/12/2026 |
