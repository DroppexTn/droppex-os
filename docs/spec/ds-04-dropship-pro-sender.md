**Édition Enterprise & Grands Comptes E-Commerce (High-Volume)**  
**Positionnement :** Le premier ERP d'expédition multi-équipes, anti-retours et multi-dépôts conçu pour les e-commerçants structurés en Tunisie.

# 1. Vision Stratégique & Analyse Comportementale de la Cible « Pro Sender »

Contrairement aux vendeurs occasionnels utilisant Dropship Lite, le client Dropship Pro Sender est une entreprise structurée (marque D2C, grand e-commerçant, distributeur B2B) expédiant entre **30 et 500+ colis par jour**. Ce client ne travaille jamais seul : son organisation repose sur une équipe divisée en rôles distincts (Confirmateurs téléphoniques, Magasiniers/Préparateurs, Agents SAV et Comptables/Financiers).

L'analyse comportementale de cette cible révèle 5 besoins critiques que le système doit résoudre nativement :

- **Cloisonnement des données & Sécurité interne :** Le dirigeant refuse que ses préparateurs de commandes ou téléopérateurs voient son chiffre d'affaires global, ses virements bancaires (Bank) ou puissent exporter l'intégralité de son fichier clients.

- **Lutte active contre le taux de retour (« Live Rescue ») :** Chaque retour génère une perte sèche (emballage, immobilisation du stock pendant 7 à 10 jours, frais de retour). L'équipe du marchand veut pouvoir intervenir en direct pendant que le livreur est encore sur le terrain.

- **Cadence industrielle à l'emballage :** Imprimer des bordereaux sur papier A4, les découper et chercher quel bordereau correspond à quel carton fait perdre un temps précieux. Le client Pro exige le format thermique (\$10 \times 10\text{ cm}\$ / \$10 \times 15\text{ cm}\$), le scan par douchette code-barres et un marquage multi-cartons infaillible (1/3, 2/3, 3/3).

- **Traçabilité des Échanges et des Lots Retours (Flux Entrant) :** Lorsqu'un lot retour revient à l'entrepôt du client, le magasinier doit distinguer immédiatement un colis refusé intact d'un article récupéré dans le cadre d'un échange (Livraison + Échange), avec une validation par code à 5 lettres sécurisée.

- **Rapprochement Comptable Automatisé (COD vs ERP) :** Le comptable du client a besoin de lier chaque ligne de virement bancaire ou chaque chèque récupéré (Livré Chq) au numéro de commande interne du site web (Order ID / SKU).

# 2. Codification & Cycle de Vie Détaillé des Expéditions

## 2.1. Codification Standardisée

- **Référence Colis Standard :** S + 10 chiffres (ex. S4568765437).

- **Sous-références Multi-Cartons :** S4568765437-1/3, S4568765437-2/3, S4568765437-3/3 (chaque étiquette possède un code-barres unique rattaché au colis maître).

- **Référence Colis Échange Retour :** E4568765437 (générée automatiquement lorsqu'une expédition est créée avec le service Livraison + Échange).

- **Référence Lot / Manifeste :** L + 10 chiffres (ex. L4568765437) pour les manifestes d'enlèvement Pick-up et les lots de retours expéditeur.

- **Référence Plainte / Ticket SAV :** P + 10 chiffres (ex. P4568765437).

- **Référence Facture / État Financier :** F + 10 chiffres (ex. F4568765437).

## 2.2. Table des États (Séparation Flux Physique & Flux Financier)

| Code État       | Intitulé de l'État         | Description & Déclencheur Métier                                                    | Visibilité Équipe Marchand       |
|-----------------|----------------------------|-------------------------------------------------------------------------------------|----------------------------------|
| **EXCR**        | Expédition Créée           | Colis saisi ou importé par Excel/API. En attente de sélection dans un manifeste.    | Brouillon / À préparer           |
| **END**         | Enlèvement Demandé         | Colis intégré dans un Manifeste Pick-up (L...). Devient actif dans tout le système. | Prêt pour ramassage              |
| **RAM**         | Ramassé                    | Manifeste ou colis scanné par le livreur lors de la collecte chez le marchand.      | Collecté par Droppex             |
| **EDEP**        | Entrée Dépôt               | Réceptionné et contrôlé (taille Petit/Moyen/Grand) au Hub Droppex.                  | En centre de tri                 |
| **TRNS**        | En Transit Inter-Dépôt     | En cours d'acheminement vers l'agence régionale du gouvernorat de destination.      | En transit régional              |
| **RDEP**        | Reçu Agence Destination    | Arrivé à l'agence locale chargée de la livraison finale.                            | Arrivé en agence locale          |
| **ENCR**        | En Cours de Livraison      | Affecté au Runsheet du livreur et sorti pour livraison.                             | En cours de livraison (Live Map) |
| **TNT1 / TNT2** | Tentative Échouée (1 ou 2) | Client injoignable, absent ou report demandé. Déclenche une alerte « Live Rescue ». | Action requise (En alerte)       |
| **LIVR**        | Livré (Espèces ou Chèque)  | Colis remis au destinataire contre espèces ou chèque (photo du chèque jointe).      | Livré (Notification envoyée)     |
| **ENCS**        | Encaissé Dépôt             | Fonds ou chèque validés par le caissier lors du débrief du livreur.                 | Encaissé — Prêt pour virement    |
| **PAYE**        | Payé & Facturé             | Virement exécuté par la Finance Droppex et facture PDF générée.                     | Payé & Clôturé                   |
| **PRTR**        | Préparation Retour Exp.    | Colis non livré après tentatives max ou annulé, regroupé en lot retour (L...).      | Préparation retour expéditeur    |
| **RTRN**        | Retour en Transit          | Lot retour en route vers l'entrepôt de l'expéditeur (Code à 5 lettres généré).      | Retour en transit                |
| **REX**         | Reçu Expéditeur            | Code à 5 lettres validé lors de la remise physique du lot retour au marchand.       | Retour réceptionné               |

# 3. MODULE 1 : Gouvernance d'Équipe & Matrice des Permissions (Lecture / Édition / Validation)

Le propriétaire du compte **Dropship Pro Sender** dispose d'un panneau d'administration interne (Gestion Utilisateurs & Rôles) lui permettant de créer ses collaborateurs en amont et de définir leurs droits selon **4 niveaux d'autorisation** :

- **Aucun accès (Masqué) :** Le module est invisible dans le menu de l'employé.

- **Lecture Seule (Read) :** Consultation autorisée, aucune modification ni suppression possible.

- **Édition / Opérationnel (Write) :** Création, modification et impression autorisées.

- **Validation Critique (Approve/Admin) :** Actions financières (Bank), validation des lots retours (REX) et exportation massive de données.

## 3.1. Matrice des Permissions par Profil Métier

| Module / Fonctionnalité Dropship Pro             | Gérant (Owner) | Confirmateur (Call Center) | Magasinier (Préparateur)  | Agent SAV (Suivi & Litiges) | Comptable (Finance)      |
|--------------------------------------------------|----------------|----------------------------|---------------------------|-----------------------------|--------------------------|
| **1. Accueil : Statistiques Volumes (Colis)**    | Complet        | Lecture seule              | Lecture seule             | Lecture seule               | Lecture seule            |
| **2. Accueil : Chiffre d'Affaires & Cash (TND)** | Complet        | Masqué                     | Masqué                    | Masqué                      | Lecture seule            |
| **3. Créer Expédition & Importation Excel**      | Complet        | Édition / Création         | Lecture seule             | Lecture seule               | Masqué                   |
| **4. Impression Bordereaux & Demande Pick-up**   | Complet        | Lecture seule              | Édition & Scan            | Lecture seule               | Masqué                   |
| **5. Suivi Temps Réel & « Live Rescue »**        | Complet        | Édition (Relance)          | Masqué                    | Édition (Modification live) | Masqué                   |
| **6. Flux Entrant (Réception Lots Retours)**     | Complet        | Masqué                     | Validation Code 5 lettres | Lecture seule               | Lecture seule            |
| **7. Plaintes & Suivi (P...)**                   | Complet        | Lecture seule              | Masqué                    | Création & Suivi            | Lecture (Volet paiement) |
| **8. Bank, Chèques, Factures & Virements**       | Complet        | Masqué                     | Masqué                    | Masqué                      | Préparation & Export     |
| **9. Sous-Comptes (Multi-Boutiques)**            | Complet        | Selon affectation          | Selon entrepôt            | Selon affectation           | Toutes boutiques         |
| **10. Journal d'Audit & Productivité Équipe**    | Complet        | Masqué                     | Masqué                    | Masqué                      | Lecture seule            |

## 3.2. Traçabilité Interne & Protection des Données Marchand

- **Journal d'Audit Horodaté (Audit Trail) :** Chaque action sur un colis (création, impression du bordereau, modification du montant COD, annulation, acceptation d'un retour) enregistre le nom du sous-utilisateur et l'heure exacte.

- **Tableau de Productivité des Confirmateurs :** Permet au gérant de mesurer combien de colis ont été saisis par chaque téléopérateur et quel est le **taux de livraison réel par téléopérateur** (idéal pour calculer les primes sur objectifs de l'équipe de confirmation).

- **Verrouillage de l'Export Base Clients :** Option permettant d'interdire aux sous-utilisateurs d'exporter la base globale des clients en Excel afin de protéger le fonds de commerce du marchand.

# 4. MODULE 2 : Création d'Expédition Avancée & Intelligence Pré-Envoi

## 4.1. Fonctionnalités Exclusives de Saisie & Qualification

1.  **Droppex Trust Score (Indice de Fiabilité Destinataire) :**

    - Dès la saisie du Numéro Mobile 1 (8 chiffres), le système affiche un indicateur basé sur l'historique de livraison :

      - **Vert :** Destinataire fiable (taux de réception élevé).

      - **Orange :** Historique mitigé ou nouveau numéro.

      - **Rouge :** Risque élevé de retour (multiples refus ou injoignabilité récurrente constatée). Le confirmateur est alerté avant même d'expédier le colis.

2.  **Référence Commande Interne (Order ID / SKU) :**

    - Champ dédié permettant de lier la commande du site e-commerce ou de l'ERP du client au bordereau Droppex S4568765437.

3.  **Catalogue d'Articles Pré-paramétrés :**

    - Enregistrement préalable des articles courants du marchand (Nom, Catégorie, Taille Petit / Moyen / Grand, Prix COD par défaut). Lors de la création d'un colis, la sélection de l'article remplit automatiquement tous les champs techniques.

4.  **Paramètres de Livraison Avancés :**

    - **Autorisation d'ouverture du colis devant le livreur :** Case à cocher (*Oui / Non*) imprimée clairement sur le bordereau.

    - **Mention Fragile & Créneau horaire souhaité :** (*Matin 08h-13h* ou *Après-midi 13h-18h*).

    - **Tarification automatique par Taille :** Application transparente du tarif de base pour la taille Petit, avec ajout automatique de **+3 DT pour Moyen** et **+6 DT pour Grand**.

    - **Assurance Premium (+10 DT TTC) :** Case à cocher avec fenêtre de confirmation (*« L'assurance premium coûtera 10 DT TTC, êtes-vous sûr de vouloir assurer l'expédition ? »*). Ce montant n'est facturé que lorsque le colis est effectivement livré.

5.  **Protocole Strict « Livraison + Échange » :**

    - Lorsque le service Livraison + Échange est choisi, le système impose la saisie de la **nature exacte de l'article à récupérer** chez le destinataire et génère automatiquement la référence retour liée. Le livreur ne pourra clôturer la livraison sur son application qu'après avoir scanné le colis repris en échange.

# 5. MODULE 3 : Entrepôt Pro, Impression Thermique & Pick-up par Douchette

1.  **Formats d'Impression Multi-Supports :**

    - **Étiquette Thermique (\$10 \times 10\text{ cm}\$ ou \$10 \times 15\text{ cm}\$) :** Compatible avec toutes les imprimantes thermiques d'entrepôt, intégrant un QR Code haute densité lisible hors-ligne et le code-barres S4568765437.

    - **Planche A4 Économique (4 bordereaux par page A4)** ou **Format A4 Standard**.

2.  **Gestion Multi-Cartons (1/3, 2/3, 3/3) :**

    - Sélection du Nombre de cartons générant autant d'étiquettes liées que nécessaire avec un marquage visuel clair (1/3, 2/3, 3/3) pour garantir qu'aucun colis multi-pièces ne soit séparé pendant le tri.

3.  **Mode « Scan-to-Manifest » (Validation Pick-up par Douchette) :**

    - Dans l'étape Demande de Pick up, le magasinier peut soit cocher les colis dans la liste, soit **scanner directement les codes-barres des colis emballés** à l'aide d'une douchette USB/Bluetooth.

    - La validation génère le manifeste L4568765437 muni d'un **QR Code Maître**. Seuls les colis inclus dans ce manifeste passent à l'état Enlèvement demandé (END) et deviennent visibles dans les opérations (Active Parcel).

# 6. MODULE 4 : « Live Rescue » (Sauvetage en Temps Réel des Colis en Souffrance)

Intégré au menu **Suivi en temps réel (Diagramme + Carte)**, le centre **Live Rescue** permet à l'équipe SAV ou Confirmation du marchand d'agir instantanément lorsqu'un livreur rencontre un obstacle sur le terrain :

- **Alerte Instantanée :** Dès qu'un livreur signale *« Client injoignable »*, *« Adresse incomplète »* ou *« Refus pour écart de prix »*, le colis remonte en tête de l'écran du marchand avec une notification sonore.

- **Actions Directes vers l'Application du Livreur :**

  - **Transmettre une précision d'adresse ou un 2e numéro de téléphone** en direct au livreur.

  - **Ajuster le montant du Contre-Remboursement (COD) à la volée** *(réservé aux profils autorisés)* : si le client final conteste le montant pour quelques dinars, le marchand peut réduire le COD instantanément pour sauver la vente. Le nouveau montant s'affiche immédiatement sur le téléphone du livreur.

  - **Reprogrammer la livraison** ou **rediriger le colis vers le point relais Droppex Office le plus proche** pour retrait sous 48h. (Point relais est faisable seulement quand le COD = 0 )

# 7. MODULE 5 : Flux Entrant Avancé & Réception Sécurisée des Retours (REX)

1.  **Séparation des Lots Retours vs Échanges :**

    - Le tableau Flux Entrant (Mes retours) distingue clairement les lots de **Colis non livrés (Retours classiques)** et les lots d'**Articles récupérés suite à un Échange**.

2.  **Contrôle par Scan avant Acceptation :**

    - En cliquant sur DÉTAILS, le magasinier du marchand visualise la liste exacte des colis composant le lot et peut les biper un par un pour vérifier la conformité physique du lot.

3.  **Validation par Code à 5 Lettres (SMS + Écran) :**

    - Dès que le marchand clique sur **ACCEPTER LE LOT** (ou dès la mise en tournée retour), un **Code unique à 5 lettres** est généré et envoyé par SMS au responsable désigné tout en s'affichant à l'écran.

    - Le livreur saisit ce code à 5 lettres sur son application pour valider la remise : tous les colis du lot passent instantanément de Retour en transit (RTRN) à Reçu expéditeur (REX) et un **Bon de Réception Retour PDF** est archivé.

# 8. MODULE 6 : Trésorerie Pro (Bank), Suivi des Chèques & Intégration Comptable

1.  **Double Suivi Financier : Espèces (Cash) vs Chèques (Livré Chq) :**

    - **Onglet Virements Espèces :** Affiche tous les états validés par la Finance Droppex avec le détail précis (Total COD encaissé, Frais de livraison, Suppléments taille +3/+6 DT, Assurance 10 DT, Frais retours, Net à virer) et le bouton **Demander un virement**.

    - **Onglet Chèques Clients :** Liste tous les colis réglés par chèque (Livré Chq), affiche la **photographie du chèque** prise par le livreur lors de la livraison, et trace l'acheminement physique du chèque papier jusqu'à sa remise en main propre à l'expéditeur.

2.  **Vision « Cash-Flow Pipeline » :**

    - Visualisation claire de la trésorerie en 3 temps : *Cash en cours de livraison sur la route* \$\rightarrow\$ *Cash encaissé en cours de débrief dépôt* \$\rightarrow\$ *Solde net validé disponible pour virement*.

3.  **Centre de Téléchargement Comptable :**

    - Téléchargement groupé des **Factures officielles PDF** (FACTURE Droppex.pdf) et des **États détaillés Excel/CSV** (Etat_Client.xlsx) incluant la référence commande interne (Order ID) pour import direct dans le logiciel comptable du client.

# 9. MODULE 6 : Return service 

- le service dans le quel suite au demande de l expediteur on assure la récupération du colis à domicile et son acheminement jusqu'à l'expéditeur.

# 10. MODULE 7 : Multi-Boutiques (Sous-Comptes), Multi-Entrepôts & Rétention VIP

1.  **Gestion Multi-Boutiques (Sous-Comptes) :**

    - Permet à un groupe e-commerce gérant plusieurs marques de créer des sous-comptes dédiés (avec nom commercial et logo distincts sur le bordereau) tout en gardant une vue consolidée pour la direction.

2.  **Adresses de Pick-up Multiples (Multi-Sites) :**

    - Possibilité d'enregistrer plusieurs adresses d'enlèvement (ex. Dépôt Central Tunis + Showroom Sousse) afin d'assigner automatiquement le ramassage à l'agence Droppex de la zone concernée.

3.  **Politique de Rétention VIP (Protection contre la désactivation à 15 jours) :**

    - Contrairement aux comptes standards qui se désactivent après 15 jours sans connexion, les comptes **Dropship Pro Sender** bénéficient d'une **protection d'activité continue**. En cas de baisse inhabituelle du volume d'expédition sur 7 jours, le système déclenche une alerte proactive au chargé de compte commercial Droppex plutôt que de bloquer l'accès du client.

4.  **Importation Excel Intelligente & API E-Commerce :**

    - Maintien du modèle d'importation Excel (Upload File Droppex.xlsx) enrichi d'un **correcteur orthographique automatique des gouvernorats et délégations**, complété par des connecteurs API/Webhooks prêts pour Shopify, WooCommerce et PrestaShop.

FYI : LIve rescue peut etre utulisée seulement quand le livreur est actif ,et peut changer seulement adress, num de tel , destinataire
