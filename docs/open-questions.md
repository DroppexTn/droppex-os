# Questions ouvertes

Toute question métier ou produit non tranchée est notée ici au lieu d'être inventée dans le code.

Les 54 points recensés par le cahier technique (OP-01 à OP-21 et AV-01 à AV-33, avec l'étape qu'ils bloquent et une éventuelle proposition par défaut) sont listés dans [technical/cahier-technique-v5.md](technical/cahier-technique-v5.md) §20. Ils restent ouverts tant qu'aucune décision n'est consignée ci-dessous ; une proposition par défaut n'est pas une décision.

| # | Sujet | Question | Statut |
| - | ----- | -------- | ------ |
| 1 | App Livreur | Identifiant définitif de l'application Android / iOS : `com.droppex.driver` est provisoire (`apps/driver/app.json`). Décision : `com.droppex.driver` est définitif (nom enregistré dans Firebase pour FCM). | Décidée le 07/12/2026 |
| 2 | Documentation | Deux documents de référence manquent : le *Cahier des Charges Technique Unifié V5.0* (03/12/2026), visé par les renvois « §x.y » du cahier technique, et le cahier *Iberis HR x Droppex* cité par DS-07 Module 7 (paie, voir AV-26). | Ouverte |
| 3 | Outillage | Lint : le squelette utilise oxlint, le cahier technique (§4, §17) prévoit ESLint (avec règle de frontières des modules) + Prettier. Garder oxlint, passer à ESLint + Prettier, ou combiner ? | Ouverte |
| 4 | Outillage | Version de Prisma (le cahier technique §4 ne la précise pas). Prisma **7**, version exacte `7.10.1` pour `prisma` et `@prisma/client`, sans `^`. Ne pas installer sans la version : l'étiquette `latest` de npm désigne une préversion de la 8. À revoir quand Prisma 8 sera stable. | Décidée le 07/12/2026 |
| 5 | Sécurité | Page OpenAPI (Swagger) : le cahier technique §8 la réserve au personnel technique. Choix retenu : publique dans tous les environnements (`/docs`, `/docs-json`), tant que l'authentification n'existe pas. À revoir avec l'authentification (DAT §10). | Décidée le 07/12/2026 |
| 6 | UI/UX | Orange de marque : les maquettes de référence divergent (`#F27420` et logo en dégradé `#FF7D26 → #EA5D06` pour Pro Sender, `#FF6B00` pour le Wallet). Quelle valeur officielle, et où sont les fichiers vectoriels du logo ? Le guide [ui-ux/README.md](ui-ux/README.md) §3.1 utilise `#F27420` en attendant. | Ouverte |
| 7 | UI/UX | Bouton principal : texte blanc sur l'orange de marque = 2,9:1, sous le minimum d'accessibilité WCAG AA (4,5:1). Proposition du guide UI/UX §3.1 : fond `#C2410C` (orange foncé, 5,18:1) en mode clair, orange vif avec texte sombre en mode sombre. À valider. | Ouverte |
| 8 | UI/UX | Couleurs des états (colis DS-01, chèques `CHQ_*`) : seules PRTR/RTRN orange, REX vert (DS-03 §6.1) et les plaintes jaune / bleu / vert (DS-03 §8.1) sont fixées par les SFD. Le reste du tableau du guide UI/UX §3.3 est une proposition. À valider. | Ouverte |
| 9 | UI/UX | Polices : Inter (interface) et JetBrains Mono (références, montants), auto-hébergées. Police arabe à choisir si l'arabe est retenu (AV-02). | Ouverte |
| 10 | Produit | Les maquettes de référence (`docs/ui-ux/`) contiennent des fonctions absentes des SFD : wallet et cartes de paiement « Droppex Pay » co-marquées avec une banque, virement express payant « Fast-Cash » (1,2 %, minimum 5 DT), score COD en pourcentage, interface en anglais. Ne pas les développer sans décision ; les SFD font foi (guide UI/UX §12). | Ouverte |
