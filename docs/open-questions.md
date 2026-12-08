# Questions ouvertes

Toute question métier ou produit non tranchée est notée ici au lieu d'être inventée dans le code.

Les 60 points recensés par le cahier technique v1.1 (OP-01 à OP-21 et AV-01 à AV-39, avec l'étape qu'ils bloquent et une éventuelle proposition par défaut) sont listés dans [technical/cahier-technique-v5.md](technical/cahier-technique-v5.md) §20. Ils restent ouverts tant qu'aucune décision n'est consignée ci-dessous ; une proposition par défaut n'est pas une décision.

## Ouvertes

Priorité : **Structurante** = touche le modèle de données, la machine à états, l'argent, les droits ou l'architecture (coûteux à défaire) ; à trancher en premier. **Normale** = le reste. Les questions structurantes sont listées en tête.

| # | Priorité | Sujet | Question |
| - | -------- | ----- | -------- |
| 20 | Structurante | Argent | **AV-34** : essai Pro Sender de 7 jours puis 30 DT par mois (demandé lors de la validation du DAT, absent des SFD) : prix, TVA, mode de paiement, et sort des sous-comptes, des utilisateurs et des fonctions Pro au retour en Lite ? |
| 21 | Structurante | Droits | **AV-35** : validation des sous-comptes Pro par le Directeur Commercial avant activation (DS-04 §10 les laisse libres) ? Si oui : délai, refus, usage avant validation ? |
| 22 | Structurante | Sécurité | **AV-36** : rotation des mots de passe tous les 60 jours pour le personnel interne, maintenue malgré l'OWASP ASVS 2.1.10 ? Si oui, pour quels publics ? |
| 23 | Structurante | Hébergement | **AV-13** : option A (cloud en Europe et déclaration INPDP) ou B (datacenter agréé en Tunisie) ? Bloque la mise en production ; comparatif PostgreSQL géré ou auto-hébergé à fournir par l'équipe technique. |
| 24 | Structurante | Données | **AV-12** : durées de conservation. Proposition « à ajuster » : colis, factures, grand livre, audit, RH 10 ans ; photos 2 ans puis archivage froid ; GPS 6 mois. Bloque la mise en production. |
| 25 | Structurante | Argent | **OP-06** (reste) : tarif du supplément de taille TG ; **OP-15** : suppléments HT ou TTC (recommandation reçue : TTC, décomposé HT/TVA sur la facture). |
| 26 | Normale | Droits | **AV-39** : la RH crée les comptes du personnel depuis la fiche employé ; l'attribution des rôles reste-t-elle à l'Access Management ? |
| 27 | Normale | Données | **AV-37** : le CIN doit-il être unique entre comptes marchands ? |
| 28 | Normale | Finance | **AV-38** : alerter quand un même RIB est utilisé par plusieurs marchands ? **AV-08** (complément) : existe-t-il un compte bancaire dédié aux fonds des marchands (compte de cantonnement) ? |
| 29 | Normale | Réseau | **OP-06** (reste) : liste complète des codes Linehaul (connus : TUN-SOU, SOU-MED, SFX-JEN). **AV-16, AV-23** : imprimantes du Hub et accès SMS/WhatsApp, à fournir au début de l'étape 1. |
| 2 | Normale | Documentation | Le cahier *Iberis HR x Droppex* cité par DS-07 Module 7 (paie, voir AV-26) manque. Dire aussi s'il décrit le générateur de contrats et kits légaux RH demandé lors de la validation du DAT (« sous-module 7.9 »). |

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
| 12 | Disponibilité | **AV-24** : 99,5 % de 06h00 à 22h00 ; sauvegarde quotidienne et PITR de 30 jours, chiffrés et hors site ; base de secours avant le déploiement national. | 08/12/2026 |
| 13 | Périmètre | **AV-27** : 500 utilisateurs internes (personnel et livreurs) ; marchands et Offices (environ 700 utilisateurs) dimensionnés en plus. | 08/12/2026 |
| 14 | Opérations | **AV-03** : outils Remove state et Bulk update : jamais de suppression physique ; événement compensatoire tracé, motif obligatoire, droit APPROVE. | 08/12/2026 |
| 15 | Opérations | **AV-06** : postes partagés du dépôt : changement rapide d'opérateur par code PIN personnel de 4 à 6 chiffres. | 08/12/2026 |
| 16 | Machine à états | **AV-17** : RET\_DEP = action menant à TNT1 ou TNT2 (pas un état) ; Livré Chq = état LIVR + mode de paiement CHEQUE. | 08/12/2026 |
| 17 | Machine à états | **AV-21** : aucun colis ne passe en ENCR ni ne sort du dépôt avant le scan du QR Code Maître du Runsheet par le livreur. | 08/12/2026 |
| 18 | Droits | **OP-19** : forçage d'un livreur indisponible uniquement par élévation superviseur, motif obligatoire tracé dans `audit_log`, notification à la RH. | 08/12/2026 |
| 19 | Bordereau | **OP-06** (en partie) : « DOM ONP P » supprimé ; taille TG ajoutée (P, M, G, TG) ; codes Linehaul TUN-SOU, SOU-MED, SFX-JEN chargés dans `linehaul_routes`. Restent le tarif TG et la liste complète (questions 25 et 29). | 08/12/2026 |
| 11 | App Livreur | Bibliothèque d'interface (non fixée par le cahier technique §4, §14) : **Uniwind** (Tailwind v4 pour React Native) + composants **react-native-reusables**, avec le même thème que les sites web. Écartés : NativeWind v5 (encore en version candidate), StyleSheet et composants maison. | 08/12/2026 |
| 30 | Outillage | Branches Git : **trois branches officielles `develop`, `staging`, `production`, pas de branche `main`**. `develop` intègre le travail (branche par défaut), `staging` déploie la pré-production, `production` la production ; fusions dans ce sens seulement, corrections urgentes depuis `production` puis reportées (DAT §16, §17). | 08/12/2026 |
