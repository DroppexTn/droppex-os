# Questions ouvertes

Toute question métier ou produit non tranchée est notée ici au lieu d'être inventée dans le code.

Les 54 points recensés par le cahier technique (OP-01 à OP-21 et AV-01 à AV-33, avec l'étape qu'ils bloquent et une éventuelle proposition par défaut) sont listés dans [technical/cahier-technique-v5.md](technical/cahier-technique-v5.md) §20. Ils restent ouverts tant qu'aucune décision n'est consignée ci-dessous ; une proposition par défaut n'est pas une décision.

| # | Sujet | Question | Statut |
| - | ----- | -------- | ------ |
| 1 | App Livreur | Identifiant définitif de l'application Android / iOS : `com.droppex.driver` est provisoire (`apps/driver/app.json`). | Ouverte |
| 2 | Documentation | Deux documents de référence manquent : le *Cahier des Charges Technique Unifié V5.0* (03/12/2026), visé par les renvois « §x.y » du cahier technique, et le cahier *Iberis HR x Droppex* cité par DS-07 Module 7 (paie, voir AV-26). | Ouverte |
| 3 | Outillage | Lint : le squelette utilise oxlint, le cahier technique (§4, §17) prévoit ESLint (avec règle de frontières des modules) + Prettier. Garder oxlint, passer à ESLint + Prettier, ou combiner ? | Ouverte |
| 4 | Outillage | Version de Prisma (le cahier technique §4 ne la précise pas). Prisma **7**, version exacte `7.10.1` pour `prisma` et `@prisma/client`, sans `^`. Ne pas installer sans la version : l'étiquette `latest` de npm désigne une préversion de la 8. À revoir quand Prisma 8 sera stable. | Décidée le 07/12/2026 |
| 5 | Sécurité | Page OpenAPI (Swagger) : le cahier technique §8 la réserve au personnel technique. Choix retenu : publique dans tous les environnements (`/docs`, `/docs-json`), tant que l'authentification n'existe pas. À revoir avec l'authentification (DAT §10). | Décidée le 07/12/2026 |
