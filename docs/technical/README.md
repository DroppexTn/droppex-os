# Cahier des charges technique (DAT)

[cahier-technique-v5.md](cahier-technique-v5.md) : *Droppex OS V5 — Cahier des charges technique final*, version 1.1 du 08/12/2026 (la 1.0 du 04/12/2026 a été validée avec recommandations ; la 1.1 les intègre, **à confirmer par le maître d'ouvrage**). Changements résumés en §22 ; analyse des recommandations dans [revue-recommandations-dat-v1.1.md](revue-recommandations-dat-v1.1.md). Copie importée le 2026-12-07 depuis `droppex-projects/docs/Document d'architecture technique (développeur)/`. Ne le modifier que sur demande.

Il dit **comment** construire Droppex OS. Le métier vient des cahiers fonctionnels ([../spec/](../spec/README.md)) ; ce document n'en ajoute ni n'en retire rien.

Étiquettes : **EF** exigence fonctionnelle, **DT** décision technique, **HYP** hypothèse à confirmer, **OPT** option facultative, **AV-xx** ambiguïté à valider.

## Sommaire et « à lire quand… »

| § | Section | À lire quand… |
| --- | --- | --- |
| 1 | Synthèse des choix, 8 règles d'or | toujours (résumé dans le `CLAUDE.md` racine) |
| 2 | Estimation de charge | dimensionnement, performance |
| 3 | Architecture globale | vue d'ensemble, serveurs |
| 4 | Stack technologique | ajout d'une bibliothèque ou d'une brique |
| 5 | Modules métier et interactions | création d'un module, appel entre modules |
| 6 | Architecture backend | tout travail dans `apps/api` |
| 7 | Modèle de données PostgreSQL | nouvelle table, migration, index |
| 8 | API REST | nouvelle route |
| 9 | Temps réel et tâches de fond | événements, Socket.IO, BullMQ, règles horaires, cache |
| 10 | Authentification, rôles et permissions | droits, périmètres, rôles |
| 11 | Sécurité | secrets, données personnelles, fichiers |
| 12 | Transactions, cohérence et argent | cycle de vie du colis, grand livre, débrief, anti-doublon, hors réseau |
| 13 | Frontend web | `apps/portal`, `apps/backoffice` |
| 14 | Application mobile Livreur | `apps/driver` |
| 15 | Exigences de performance | objectifs 0,2 s et 2 s |
| 16 | Infrastructure, déploiement | Docker, environnements, sauvegardes, surveillance |
| 17 | Organisation du projet et conventions pour Claude Code | arborescence cible, nommage, CLAUDE.md, rules, skills, garde-fous |
| 18 | Ordre de développement | savoir dans quelle étape on est et ce qui bloque |
| 19 | Stratégie de tests | écrire des tests |
| 20 | Ambiguïtés à valider (OP-01..21, AV-01..39) | avant de coder une règle : est-elle tranchée ? |
| 21 | Annexe — conformité avec les 10 cahiers (DS-01..DS-10) | correspondance DS-xx, contradictions entre cahiers |
| 22 | Résumé des changements de la v1.1 | savoir ce qui a changé depuis la v1.0 |
