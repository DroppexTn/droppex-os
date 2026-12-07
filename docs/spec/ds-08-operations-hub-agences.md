Ce document constitue le cahier des charges granulaire du **Module 2 (Opérations, Hub Central & Agences)** de **Droppex OS (V5.0)**. Il définit chaque écran, chaque champ de base de données, chaque règle de gestion, chaque cas d'erreur (exception terrain) et les droits d'accès exacts des acteurs d'exploitation.

1\. Acteurs du Module & Matrice des Permissions Opérationnelles

Dans chaque branche (Hub Central Sousse, Agence Tunis, Agence Sfax, Agence Sidi Bouzid, etc.), quatre profils opérationnels interagissent avec ce module :

- **Chef Dépôt (Responsable d'Agence / Hub Manager) :** Pilote l'agence, valide les écarts, gère le dispatch des circuits, débloque les anomalies et clôture la journée d'exploitation.

- **Magasinier / Agent de Quai (Réception & Tri) :** Scanne les entrées/sorties physiques (Pick-up entrants, tri vers les bacs de circuits, sacs inter-dépôts, débrief physique des retours le soir).

- **Agent de Dispatch (Planificateur de Tournées) :** Affecte les colis aux livreurs selon leur circuit et la capacité de leur véhicule, génère et imprime les Runsheets.

- **Caissier d'Agence (Gestionnaire Caisse & Chèques) :** Réalise le débrief financier (encaissement espèces et chèques contre décharge), gère le coffre agence (DailyCash) et prépare le versement bancaire quotidien.

| Sous-Module / Action Système                                 | Chef Dépôt        | Magasinier            | Agent Dispatch          | Caissier Agence        |
|--------------------------------------------------------------|-------------------|-----------------------|-------------------------|------------------------|
| **2.1. Planification & Suivi des Ramassages (Pick-up)**      | Édition & Forçage | Lecture seule         | Création & Affectation  | Masqué                 |
| **2.2. Réception Quai (EDEP) & Rectification Taille**        | Complet           | Scan & Rectification  | Lecture seule           | Masqué                 |
| **2.3. Tri, Ensachage & Linehaul Inter-Agences (TRNS)**      | Complet           | Scan & Scellage Sacs  | Lecture seule           | Masqué                 |
| **2.4. Affectation Circuits & Génération Runsheets (R...)**  | Complet           | Impression seule      | Création & Édition      | Lecture seule          |
| **2.5. Monitoring Live des Tournées (ENCR)**                 | Complet           | Masqué                | Édition / Réaffectation | Lecture seule          |
| **2.6. Débrief Étape 1 : Réception Physique Retours**        | Validation Écarts | Scan & Saisie État    | Lecture seule           | Lecture seule (Verrou) |
| **2.7. Débrief Étape 2 : Encaissement COD & Chèques**        | Validation Écarts | Masqué                | Masqué                  | Encaissement & Clôture |
| **2.8. Gestion du Stock Dépôt & Préparation Retours (PRTR)** | Complet           | Création Lots Retours | Lecture seule           | Masqué                 |

2\. Sous-Module 2.1 : Orchestration des Ramassages (Pick-up / État END vers RAM)

Lorsque l'expéditeur (Dropship Lite/Pro ou Droppex Office) sélectionne ses colis et génère son manifeste d'enlèvement L4568765437, les colis passent à l'état END (Enlèvement Demandé) et deviennent visibles dans l'onglet Active Parcel / Ramassages de l'agence rattachée à l'adresse de l'expéditeur.

# 2.1.1. Description de l'Écran « Console de Dispatch Pick-up »

- **Filtres en haut d'écran :** Date, Délégation de l'expéditeur, Volume du manifeste (*Petit : 1–10 colis*, *Moyen : 11–50 colis*, *Grand : \> 50 colis*), Statut du Pick-up (*En attente d'affectation*, *Affecté au livreur*, *En cours de collecte*, *Ramassé RAM*, *Échec de ramassage*), Recherche par Réf Manifeste L... ou Nom Boutique.

- **Colonnes du Tableau Principal :**

  1.  Réf. Manifeste (ex. L4568765437) — Cliquable pour voir la liste des colis S... inclus.

  2.  Heure de Demande (Horodatage exact + compteur SLA : passe à l'orange après 2h d'attente, au rouge après 4h).

  3.  Expéditeur & Tier (Nom commercial, Badge PRO SENDER / LITE / OFFICE, Téléphone).

  4.  Délégation & Adresse d'Enlèvement (Avec lien vers le point GPS).

  5.  Volume Attendu : Nombre total de colis + Répartition par taille (X Petit, Y Moyen, Z Grand) + Nombre total de cartons.

  6.  Véhicule Recommandé : Calculé automatiquement par le système (Fourgonnette si \< 40 petits colis ; Camion obligatoire si \> 40 colis ou présence de plusieurs colis Grand).

  7.  Livreur Affecté : Liste déroulante des livreurs actifs sur ce secteur aujourd'hui.

  8.  Actions : Boutons \[Affecter / Réaffecter\], \[Imprimer Ordre de Mission\], \[Signaler Anomalie\].

# 2.1.2. Règles de Gestion & Cas d'Exception (Terrain)

- **RG-OP-01 (Heure limite / Cut-off Pick-up) :** Toute demande de Pick-up validée avant **14h00** doit être affectée pour ramassage le jour même. Toute demande créée après 14h00 est basculée automatiquement sur le planning de ramassage du lendemain matin (sauf dérogation manuelle du Chef Dépôt pour un client VIP Pro Sender).

- **RG-OP-02 (Écart de quantité au ramassage chez le client) :**

  - *Cas A (Marchand remet moins de colis que prévu sur le manifeste L...) :* Si le manifeste L4568765437 contient 20 colis mais que seuls 18 sont prêts, les 18 colis scannés passent à l'état RAM. Les 2 colis non remis sont automatiquement détachés du manifeste L4568765437 et rétrogradés à l'état EXCR (Expédition Créée) dans l'espace du marchand pour ne pas fausser les statistiques du dépôt.

  - *Cas B (Marchand remet des colis supplémentaires non listés sur le manifeste) :* Si le colis porte un bordereau EXCR valide, le scan du livreur (ou du magasinier à l'entrée dépôt) l'ajoute dynamiquement au manifeste L4568765437 et le passe en RAM/EDEP.

3\. Sous-Module 2.2 : Réception Quai, Entrée Dépôt (EDEP) & Contrôle Contradictoire

À l'arrivée des véhicules de collecte au Hub ou à l'Agence (généralement entre 15h00 et 19h00), aucun colis ne peut être trié ou expédié sans passer par le Poste de Réception Quai.

# 3.1. Description de l'Écran « Poste de Scan Entrée Dépôt (EDEP) »

L'écran est conçu pour fonctionner sans souris (100 % clavier / douchette code-barres) avec des retours sonores distincts :

- **Zone de Scan Centrale :** Champ actif permanent Scanner Code-Barres Colis (S...) ou Manifeste (L...).

- **Panneau de Contrôle Visuel Immédiat (Affiché en \< 0,2 seconde après le bip) :**

  - Affiche en très grand : **Référence S4568765437**, **Expéditeur**, **Gouvernorat & Délégation de Destination**, **Service (LIVRAISON, LIVRAISON + ÉCHANGE, RÉCUPÉRATION)** et **Taille Déclarée (PETIT / MOYEN / GRAND)**.

  - Si le colis est **Multi-cartons** (ex. Nombre de cartons = 3), l'écran affiche : **CARTON 1/3 SCANNÉ — EN ATTENTE DES CARTONS 2/3 ET 3/3**. Tant que les 3 sous-codes-barres ne sont pas bippés, le colis maître reste en statut Réception Partielle (Bloqué au Quai).

# 3.2. Procédure de Rectification de Taille & Tarif (+3 DT / +6 DT)

Pour contrer la sous-déclaration volontaire de la taille des colis par certains expéditeurs (qui cochent Petit pour ne pas payer le supplément Moyen ou Grand) :

1.  Lorsque le magasinier scanne le colis S4568765437, l'écran affiche en gros : **TAILLE DÉCLARÉE : PETIT (Frais : 7,000 DT)**. (la taille sera détectable à partir du bordereau en gras )

2.  Juste en dessous, deux boutons de raccourci clavier (ou tactiles) sont accessibles :

    - **\[F2\] Rectifier en MOYEN (+3,000 DT)**

    - **\[F3\] Rectifier en GRAND (+6,000 DT)**

3.  **Action déclenchée automatiquement en cas de clic sur \[F2\] ou \[F3\] :**

    - Capture d'une photo rapide via la webcam du poste de pesée/quai (ou appareil mobile du magasinier) comme preuve contradictoire en cas de réclamation client.

    - Mise à jour immédiate des frais de livraison du colis dans la base de données (Frais de base + 3 DT ou + 6 DT).

    - **Impression automatique d'un mini-ticket « Rectification Taille / Tarif »** à coller sur le colis à côté du bordereau initial.

    - Envoi d'une notification dans le centre de notifications de l'expéditeur : *« Colis \#S4568765437 : Taille rectifiée de Petit à Moyen au centre de tri (+3 DT HT). »*

# 3.3. Alertes Sonores du Poste de Scan EDEP

- **Bip Court Aigu (Vert) :** Colis valide, passé à l'état EDEP — Indique à l'écran le **Bac de Tri (Destination)** dans lequel le poser.

- **Double Bip (Jaune) :** Colis Multi-carton (1/3) ou Colis Échange (vérifier l'étiquette échange).

- **Sirène d'Erreur Grave (Rouge — Bloque l'écran) :**

  - Colis déjà annulé par le marchand (Annuler la livraison).

  - Colis déjà marqué comme LIVR ou REX (tentative de réutilisation frauduleuse d'un ancien bordereau photocopié par un expéditeur).

  - Code-barres inconnu .

4\. Sous-Module 2.3 : Tri, Ensachage & Transit Inter-Agences (Linehaul / État TRNS vers RDEP)

Ce sous-module gère le flux entre le Hub Central et les agences régionales (ex. colis collectés à Sousse destinés à Tunis, Bizerte, Nabeul, Sfax ou Sidi Bouzid).

# 4.1. Constitution des Sacs / Conteneurs de Transit (Linehaul Manifest)

Les petits et moyens colis ne voyagent jamais en vrac dans les camions inter-dépôts pour éviter les pertes (Perte) :

1.  Sur l'écran **« Préparation Transit Inter-Dépôt »**, le magasinier sélectionne l'**Agence de Destination** (ex. Agence Tunis Nord) et clique sur **\[Ouvrir un Nouveau Sac / Palette\]**.

2.  Le système génère un identifiant de contenant unique **L-SAC-4568765437**.

3.  Le magasinier scanne en rafale tous les colis destinés à Tunis Nord et les place physiquement dans le sac.

    - *Verrou de routage :* Si le magasinier scanne par erreur un colis destiné à **Sfax** alors que le sac ouvert est pour **Tunis**, l'écran clignote en rouge avec une alarme sonore : *« ERREUR DE TRI : Ce colis va à SFAX, pas à TUNIS ! »*.

4.  Une fois le sac plein, le magasinier clique sur **\[Fermer & Sceller le Sac\]**, saisit le numéro du scellé plastique de sécurité, et imprime l'étiquette maîtresse du sac (L-SAC-...).

5.  Lors du départ du camion navette (Linehaul), le chauffeur inter-dépôts scanne les étiquettes maîtresses des sacs : tous les colis contenus à l'intérieur passent instantanément à l'état **TRNS (En Transit Inter-Dépôt)**.

# 4.2. Réception et Désensachage à l'Agence de Destination (RDEP)

1.  À l'arrivée du camion navette le matin (ex. 06h30 à l'Agence de Destination), le magasinier local scanne l'étiquette maîtresse du sac L-SAC-....

2.  Il ouvre le sac et bippe les colis un par un pour les ranger dans les casiers des circuits de livraison locaux (Circuit). Chaque colis bippé passe à l'état **RDEP (Reçu Agence Destination)**.

3.  **Gestion automatique des Manquants Inter-Agences :** Si le sac L-SAC-... contenait 40 colis au départ de Sousse mais que seuls 39 colis sont bippés à Tunis à 07h30, le 40e colis passe automatiquement en statut **ALERTE MANQUANT LINEHAUL** sur l'écran des deux Chefs Dépôt (Sousse et Tunis) et sur le Dashboard Super Admin, déclenchant une recherche immédiate avant la perte définitive.( **ALERTE MANQUANT LINEHAUL ne s'affiche pas sur dropship )**

5\. Sous-Module 2.4 : Smart Dispatch, Affectation des Circuits & Génération des Runsheets (R...)

Ce sous-module s'exécute chaque matin entre **07h00 et 08h30** pour préparer le départ des livreurs et éditer le document Runsheet Livreur.pdf.

# 5.1. Paramétrage de la Matrice des Circuits (Circuits)

Chaque agence découpe sa zone géographique en **Circuits** (ex. *Circuit 1 : Sousse Médina / Corniche / Boujaafar*, *Circuit 2 : Sahloul / Hammam Sousse*, *Circuit 3 : Sidi Bouzid Centre*) :

- Chaque Délégation est rattaché par défaut à un Circuit principal.

- Chaque Livreur possède un circuit par défaut, un type de véhicule (Fourgonnette, Camion) et un type de contrat (Contractuel, Sous-Traitant, Extra).

# 5.2. Écran « Constructeur de Tournées (Runsheet Builder) »

L'écran se présente en **deux colonnes côte à côte** :

- **Colonne Gauche (« Stock Colis Disponibles au Dépôt ») :**

  - Regroupe tous les colis à l'état EDEP, RDEP, ou TNT1/TNT2 (dont la date de report est aujourd'hui) ainsi que les lots de retours PRTR prêts à être rendus aux marchands de la zone.

  - Classés automatiquement par Circuit et par ancienneté (les colis à leur 2e tentative ou en retard SLA apparaissent avec un badge prioritaire).

- **Colonne Droite (« Livreurs Disponibles Aujourd'hui ») :**

  - Affiche uniquement les livreurs **Actifs** de la branche (les livreurs en congé/maladie dans le module RH ou dont le véhicule est à l'état En entretien / Accidentée dans Gestion de Flotte sont grisés et verrouillés) ( avec possibilité de forcage depuis l admin ou RH )

  - Pour chaque livreur, une jauge de charge indique :

    - Nombre de colis affectés (ex. 42 / 55 colis max).

    - Volume occupé (calculé selon le nombre de colis Petit, Moyen, Grand par rapport au véhicule Fourgonnette ou Camion).

    - Valeur COD Totale Embarquée (ex. 3 850,000 DT — vérifie que la valeur totale de la tournée ne dépasse pas le plafond de caisse autorisé pour ce profil de livreur).

# 5.3. Génération et Structure Exacte du Runsheet Livreur.pdf (R4568765437)

Une fois l'affectation validée par le Chef Dépôt ou l'Agent de Dispatch :

1.  Le système génère la référence unique **R4568765437**, passe les colis de livraison à l'état **ENCR (En Cours de Livraison)** et les lots retours à l'état **RTRN (Retour en Transit)**.

2.  Le document PDF imprimable **Runsheet Livreur.pdf** est généré avec la mise en page standardisée suivante :

    - **En-tête :** Logo Droppex, Référence R4568765437, **QR Code Maître du Runsheet** (pour scan rapide sur App. Livreur), Date et Heure d'édition, Agence, Nom & Téléphone du Livreur, Matricule du Véhicule, Nom du Circuit.

    - **Tableau des Livraisons (Ordonné selon la séquence géographique des arrêts) :**

      - N° Ordre (1, 2, 3...)

      - Code-Barres 1D + Référence Colis (S...) (Scannable directement sur la feuille lors du débrief du soir si besoin).

      - Expéditeur (Nom de la boutique).

      - Destinataire & Téléphones (Tél 1 / Tél 2).

      - Délégation & Note Adresse.

      - Type Service & Spécificités : Indique clairement **LIV**, **LIV + ÉCHANGE (Récupérer E...)**, **MULTI-CARTONS (3/3)**, ou **OUVERTURE AUTORISÉE**.

      - Montant COD (TND) (ou mention 0.000 DT - Prépayé).

      - Case Statut / Émargement Terrain (Pour note manuelle de secours).

    - **Pied de Page Récapitulatif & Zone de Signatures :**

      - Nombre Total de Colis Sortis \| Nombre de Cartons Physique \| Nombre d'Échanges Attendus \| **TOTAL COD ATTENDU (TND)** (en gras taille 14).

      - *Signature Livreur au départ (Reconnaissance de prise en charge physique et financière)* \| *Signature Magasinier Départ*.

      - les ligne du runsheet doivent etre triée selon l adress de livraison (les adress semblable doivent etre groupé )

6\. Sous-Module 2.5 : Monitoring Live des Tournées & Gestion des Exceptions en Journée

Pendant que les livreurs sont sur la route (08h30 – 17h00), le Chef Dépôt et l'Agent Dispatch disposent d'un écran **« Tour de Contrôle Agence »** :

1.  **Suivi d'Avancement par Livreur (Barres de progression en direct) :**

    - Affiche pour chaque livreur : % de la tournée traité, Livrés Espèces, Livrés Chèque, En attente Live Rescue, Retours Dépôt, Pick-ups réalisés, et Position GPS actuelle + Heure du dernier scan.

2.  **Alerte « Livreur Inactif / Anomalie GPS » :**

    - Si un livreur n'a effectué aucune action sur son application pendant plus de **90 minutes** en pleine journée, ou s'il tente de marquer plusieurs colis en Retourné dépôt en moins de 2 minutes (comportement typique de « vidage de tournée sans passage »), une alerte clignote sur l'écran du Chef Dépôt.

3.  **Transfert de Colis ou de Pick-up entre Deux Livreurs sur la Route :**

    - Si le Livreur A tombe en panne (Accidentée / Entretien) ou est débordé, le Chef Dépôt peut sélectionner les colis restants du Runsheet R-A et les transférer sur le Runsheet R-B du Livreur B qui vient à sa rencontre, en traçant le changement de responsabilité à la minute près.

7\. Sous-Module 2.6 & 2.7 : Le « Double Débrief » de Fin de Journée (Architecture debrief.png Blindée)

En fin de journée (16h30 – 19h30), le retour des livreurs est le moment où se jouent la sécurité des marchandises et la sécurité du cash. Le système sépare strictly l'écran du Magasinier et l'écran du Caissier avec un verrouillage séquentiel.

# 7.1. ÉTAPE 1 : Écran « Débrief Physique — Magasin » (Opéré par le Magasinier)

Le livreur se présente d'abord au comptoir du Magasinier avec son camion :

1.  Le magasinier scanne le QR Code du Runsheet R4568765437 (ou le QR Code « Fast-Pass » sur le téléphone du livreur).

2.  L'écran affiche **3 bacs virtuels de contrôle physique** que le magasinier doit vider par scan :

    - **Bac A — Colis Non Livrés à Réintégrer au Dépôt (TNT1, TNT2, PRTR) :**

      - Si sur une tournée de 40 colis, le livreur en a livré 33, l'écran affiche : **7 COLIS NON LIVRÉS ATTENDUS EN RETOUR PHYSIQUE**.

      - Le magasinier doit obligatoirement biper les 7 colis un par un avec sa douchette.

      - *Contrôle d'intégrité :* Pour chaque colis bippé, le magasinier confirme que l'emballage est intact. Si un colis revient ouvert ou abîmé, il clique sur \[Signaler Avarie Livreur\] (photo obligatoire).

    - **Bac B — Colis d'Échange Récupérés chez les Clients (E...) :**

      - Si le livreur a livré 3 colis en mode Livraison + Échange, le système exige le scan des **3 colis retours d'échange (E456...)** correspondants.

    - **Bac C — Lots de Retours Expéditeur Non Remis (RTRN) :**

      - Si le livreur devait rendre un lot retour à un marchand mais que la boutique était fermée (pas de code REX saisi), le magasinier rescanne le lot retour pour le réintégrer au dépôt.

3.  **Verrou de Clôture Physique :**

    - Si le compte est bon (7/7 non livrés scannés + 3/3 échanges scannés), le bouton vert **\[VALIDER LE DÉBRIEF PHYSIQUE & DÉBLOQUER LA CAISSE\]** s'active.

    - **Que se passe-t-il s'il manque un colis physique ?** (ex. le livreur n'en rend que 6 sur 7) : Le système **interdit** au magasinier de clôturer. Seul le **Chef Dépôt** (avec son mot de passe superviseur) peut cliquer sur **\[Forcer Clôture avec Manquant Livreur\]**, ce qui passe immédiatement le 7e colis à l'état LITIGE LIVREUR (RETENUE SUR PAIE) et impute la valeur du remboursement sur la fiche RH du livreur.

# 7.2. ÉTAPE 2 : Écran « Débrief Financier — Caisse » (Opéré par le Caissier Agence)

Une fois l'Étape 1 validée au magasin, le dossier du livreur apparaît automatiquement dans la file d'attente de l'écran du **Caissier** :

1.  **Tableau de Synthèse Financière du Runsheet R4568765437 :**

    - Total Colis Livrés Payés Espèces : ex. 31 colis = **1 845,000 DT**.

    - Total Colis Livrés Payés par Chèque (Livré Chq) : ex. 2 colis = **420,000 DT**.

    - Total Général Encaissé sur la Tournée = **2 265,000 DT**.

2.  **Contrôle Unitaire des Chèques (Livré Chq) :**

    - Pour chacun des 2 chèques, l'écran affiche la **photo prise par le livreur sur son téléphone**, le numéro du chèque, la banque et le montant attendu.

    - Le caissier prend les 2 chèques papier des mains du livreur, vérifie la signature et le montant, et coche \[Chèque Physique Reçu & Conforme\] pour chaque ligne.

3.  **Billetage & Saisie des Espèces Remises :**

    - Le caissier dispose d'une calculatrice de billetage intégrée (Nb billets de 50 DT, 20 DT, 10 DT, 5 DT + Monnaie) ou saisit le montant total d'espèces compté devant le livreur.

    - **Gestion des Écarts de Caisse :**

      - *Si Montant Remis = Montant Attendu (1 845,000 DT)* : Le caissier clique sur **\[VALIDER ENCAISSEMENT & CLÔTURER RUNSHEET\]**.

      - *Si Montant Remis \< Montant Attendu (ex. il manque 15,000 DT)* : Le système affiche en rouge **ÉCART DE CAISSE : -15,000 DT**. La clôture nécessite la validation d'une **Reconnaissance d'Écart de Caisse** (signée par le livreur), qui inscrit automatiquement une dette de -15,000 DT sur le compte RH/Paie du livreur tout en créditant les marchands à 100 % pour ne jamais bloquer le paiement des clients Droppex.

4.  **Effets Immédiats de la Validation Caisse :**

    - Tous les colis livrés de la tournée passent de l'état LIVR à l'état **ENCS (Encaissé Dépôt)**, les rendant immédiatement éligibles à la facturation et au virement bancaire dans le module Finance.

    - Le compteur Caisse sur l'application mobile du livreur retombe à **0.000 DT**.

    - Impression d'un **Ticket de Quittance de Débrief** en double exemplaire (un exemplaire signé remis au livreur comme preuve qu'il a rendu ses colis et son argent, un exemplaire archivé en caisse).

# 7.3. Clôture de Caisse Journalière Agence (DailyCash Reconciliation)

Chaque soir après le passage du dernier livreur, le Caissier d'Agence clôture sa journée :

Montant versé au banke

- L'écran affiche le **DailyCash théorique de l'agence** (Somme de tous les débriefs des references appartenant au client A (c est une identification mise par l utilisateur dans le profile expediteur ) e

- on a va Ajouter module de caisse journalière pour les bureaux Droppex, permettant à chaque agence de saisir ses recettes et dépenses du jour, et au caissier général au siège de les contrôler et les valider.

> Côté Bureau (Saisie) : Le responsable saisit la date, le Total débrief (ex. 92801.3), le solde/report précédent (ex. 21/11 : 0), le Reste caisse (ex. 72730), ainsi que la liste des dépenses du jour.
>
> Catégories de dépenses à gérer : Carburant (camions/véhicules), Déplacements/Taxi, Paiement livreurs extras, Paiements contre-remboursement (COD) clients, Fournisseurs/Achats en gros, Entretien/Nettoyage, et Autre.
>
> Côté Siège (Validation) : Le caissier général visualise les caisses de tous les bureaux (filtrées par agence, date et statut), vérifie le détail des lignes et peut Valider (verrouillage de la journée) ou Rejeter avec un commentaire.À préciser avant le développement : La formule exacte reliant le *Total débrief*, le *solde précédent*, les *dépenses* et le *Reste caisse*, ainsi que l'ajout éventuel de pièces jointes

- Le lendemain matin, le caissier effectue le versement à la banque (ou remise au transporteur de fonds), saisit la **Référence du Bordereau de Versement Bancaire** et téléverse le **scan/photo du reçu bancaire**.

- Le statut de la caisse agence de la veille passe de *« En Coffre Agence »* à *« Déposé en Banque — Prêt pour Réconciliation Finance Siège »*.

8\. Sous-Module 2.8 : Gestion du Stock en Souffrance & Préparation des Lots Retours (PRTR vers RTRN)

Pour éviter que les dépôts ne s'engorgent de colis non livrés :

# 8.1. Règles Automatiques du Casier « Colis en Instance (TNT1 / TNT2) »

- **1er Échec (TNT1) :** Le colis est rangé dans le bac « À relivrer demain » (ou dans le bac « Reporté à Date X » si le client a convenu d'un report précis).

- **2e Échec (TNT2) :** Le colis déclenche une tâche obligatoire de **Confirmation Téléphonique Agence / Service Client** avant toute 3e sortie.

- **3e Échec ou Refus Définitif (Retour Source) :** Lors du scan au débrief magasinier, l'écran indique immédiatement au magasinier : **MAXIMUM DE TENTATIVES ATTEINT — PLACER DANS LE BAC RETOUR EXPÉDITEUR (PRTR)**.

# 8.2. Génération des Lots de Retours Expéditeur (L-RET-...)

1.  Chaque matin (ou deux fois par semaine selon la zone), le magasinier ouvre l'écran **« Préparation des Retours Expéditeur (PRTR) »**.

2.  Le système regroupe automatiquement tous les colis en PRTR et tous les colis d'échange récupérés (E...) **par Commerçant Expéditeur**.

3.  Le magasinier sélectionne un commerçant (ex. Boutique Mode TN — 7 colis retour), bippe les 7 colis pour les mettre dans un sac/carton retour, et clique sur **\[Générer Lot Retour\]**.

4.  Le système crée le lot **L4568765437**, imprime l'étiquette du lot, passe les colis en **RTRN (Retour en Transit)** lorsqu'il est affecté à un livreur, et déclenche la visibilité du bouton **ACCEPTER LE LOT** (avec génération du **Code à 5 lettres**) dans le menu Flux Entrant de l'expéditeur.
