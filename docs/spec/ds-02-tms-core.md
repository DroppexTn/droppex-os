**Positionnement :** Le Moteur Central de Transport et d'Exploitation Dépôt (Transport Management System & Hub WMS) — Le Cœur Opérationnel qui pilote chaque mouvement physique, chaque scan et chaque transition d'état du réseau Droppex.

Si Dropship Pro/Lite est la vitrine commerciale pour vos e-commerçants et que les modules Finance, Flotte, SAV et RH sont les organes de gestion, le TMS Core est le système nerveux central installé au cœur du Hub Central (Sousse) et des Agences Régionales (Tunis, Sfax, Sidi Bouzid, etc.). C'est lui qui orchestre le cycle physique de la marchandise, de la minute où le camion franchit le portail du dépôt jusqu'à la clôture finale du colis.

1\. Architecture Physique & Logique d'un Dépôt Droppex dans le TMS

Pour éliminer les colis posés au sol sans traçabilité (« trous noirs » en entrepôt), le TMS modélise chaque dépôt (Hub ou Agence) en **6 Zones Physiques à Codes-Barres (Zones d'Emplacement)** :

| Code Zone Dépôt | Nom de la Zone Physique                   | Fonction Opérationnelle dans le TMS                                                                                                                        |
|-----------------|-------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Z-QUAI-IN**   | **Quai de Déchargement (Entrée)**         | Zone tampon où arrivent les camions de Pick-up (RAM) et les navettes inter-agences (TRNS) avant le tri.                                                    |
| **Z-TRI-CIRC**  | **Casiers / Bacs de Circuits Locaux**     | Bacs physiques numérotés par circuit de livraison locale (ex. BAC-CIRC-01 : Sahloul, BAC-CIRC-02 : Khezama) prêts pour le Runsheet du lendemain matin.     |
| **Z-TRI-HUB**   | **Portique d'Ensachage Inter-Agences**    | Racks de sacs scellés (L-SAC-...) dédiés aux autres gouvernorats pour le départ des navettes de nuit (Linehaul).                                           |
| **Z-INST-CAG**  | **Cage des Instances & Reports (TNT1/2)** | Zone grillagée où sont stockés les colis non livrés qui doivent ressortir à une date précise (report client) ou après confirmation téléphonique.           |
| **Z-RET-MARCH** | **Travée des Retours Expéditeurs (PRTR)** | Casiers classés par marchand où s'accumulent les colis refusés/annulés et les échanges récupérés (E...) en attente de constitution d'un Lot Retour (RTRN). |
| **Z-LITIGE**    | **Cage Sécurisée Avaries & Litiges**      | Zone isolée sous clé pour les colis endommagés (Endommagement visible), ouverts ou faisant l'objet d'une enquête SAV (P...).                               |

- **Règle d'Or TMS (« Scan-to-Location ») :** Dans le dépôt, un colis ne bouge jamais sans être bippé. Chaque bac, chariot ou étagère possède un **QR Code d'emplacement fixe** collé dessus.

2\. PILIER 1 : Référentiel Géographique & Moteur de Routage National (« Routing Engine »)

Le TMS Core contient l'intelligence géographique qui décide automatiquement par quelles agences et quel circuit un colis doit passer dès sa création (EXCR).

# 2.1. Table Maîtresse de Découpage Territorial Tunisien

Le système maintient une hiérarchie géographique à **4 niveaux** :

- **Niveau 1 — Gouvernorat (24 gouvernorats).**

- **Niveau 2 — Délégation & Localité / Code Postal.**

- **Niveau 3 — Branche / Agence Droppex de Rattachement** (ex. le Gouvernorat de Monastir ou Mahdia peut être rattaché au Hub de Sousse ou disposer de sa propre agence locale).

- **Niveau 4 — Circuit de Livraison (Circuit) & Zone Tarifaire/Délai :**

  - *Zone A (Urbaine Quotidienne - J+1) :* Passage des livreurs 6j/7.

  - *Zone B (Périurbaine - J+1 / J+2) :* Passage 3j/7 (ex. Lundi, Mercredi, Vendredi).

  - *Zone C (Rurale Éloignée / Délégation isolée) :* Passage programmé à jours fixes (ex. Mardi et Jeudi) — Le TMS bloque automatiquement l'affectation d'un colis Zone C sur un Runsheet un jour où le circuit n'est pas ouvert.

# 2.2. Géocodage Progressif (Apprentissage Automatique des Adresses)

En Tunisie, les adresses textuelles (Note adresse) sont souvent informelles. Le TMS Core construit sa propre **Base de Données Géographique Propriétaire** :

- Chaque fois qu'un livreur livre avec succès un colis (LIVR) à un numéro de téléphone Numéro Mobile 1, le TMS enregistre les **coordonnées GPS exactes de l'endroit où le scan LIVR a eu lieu** et les associe à ce numéro de téléphone.

- Lors d'une future commande de ce même client (même chez un autre e-commerçant), le TMS connaît déjà le point GPS exact de sa porte et place automatiquement le marqueur au bon endroit sur la carte du livreur.

3\. PILIER 2 : Gestion du Premier Kilomètre (« First-Mile & Pick-up Engine »)

Ce moteur pilote tout ce qui entre dans le réseau Droppex depuis les entrepôts des e-commerçants et des Droppex Office.

# 3.1. Algorithme d'Affectation des Ramassages (END vers RAM)

1.  **Regroupement par Secteur & Heure de Cut-off (14h00) :**

    - Le TMS regroupe toutes les demandes de Pick-up (END) par zone géographique et calcule le **Volume Cumulé Estimé** :  
      > **Score de Volume = (Nb Petit x 1) + (Nb Moyen x 3) + (Nb Grand x 8)**

    - Si le Score de Volume d'un marchand dépasse la capacité résiduelle de la Fourgonnette du livreur de quartier, le TMS alerte le Dispatch pour envoyer un **Camion dédié de collecte**.

2.  **Double Mode d'Acquisition Physique au Ramassage :**

    - **Scan Manifeste Maître (L4568765437) :** Pour les gros marchands pressés, le livreur scanne le QR Code du manifeste papier L.... Les colis passent en statut **RAM (Ramassé — Sous réserve de pointage quai)**.

    - **Scan Colis Unitaire (S4568765437) :** Pour les petits volumes, le livreur bippe chaque colis un par un. Le statut passe en **RAM (Ramassé — Pointé contradictoirement)**.

4\. PILIER 3 : Opérations de Quai, Tri & Cross-Docking (« Hub Sortation WMS »)

C'est ici que se joue la productivité du dépôt entre **15h00 et 21h00** et entre **06h00 et 08h00**.

# 4.1. Le Banc de Réception & Contrôle Quai (EDEP)

Lorsqu'un colis est bippé à la douchette sur le quai de déchargement (Z-QUAI-IN) :

1.  **Réconciliation Automatique avec le Manifeste L... :**

    - Le TMS coche le colis comme *« Physiquement Reçu au Dépôt »*.

    - Si un manifeste L4568765437 annonçait 30 colis et que seuls 28 sont bippés sur le quai, le TMS clôture le manifeste avec **2 colis en anomalie (Écart Ramassage)**, rétrograde automatiquement les colis non remis par le marchand à l'état EXCR, ou ouvre une alerte sur le livreur si ce dernier avait validé un scan unitaire.

2.  **Contrôle Dimensionnel & Rectification de Tarif (Petit / Moyen +3 DT / Grand +6 DT) :**

    - L'opérateur de quai voit la taille déclarée s'afficher en géant sur son écran (La taille P,M,G est affiché en geant sur le bordereau du colis ). En 1 touche (\[F2\] ou \[F3\]), il rectifie la taille, déclenche la prise de photo webcam, met à jour le prix dans le moteur financier et imprime le mini-ticket de rectification.

3.  **Gestion du Colis Multi-Pièces (1/3, 2/3, 3/3) au Tri :**

    - Un colis multi-cartons possède un **Verrou d'Unité Logistique (Shipment Consolidation Lock)** : le TMS **interdit** d'ensacher ou d'affecter à un livreur un colis de 3 cartons si seuls 2 cartons sur 3 ont été bippés dans la même agence (EDEP/RDEP). Les cartons présents sont dirigés vers un bac d'attente *« Regroupement Multi-Cartons »* jusqu'à ce que le 3e carton soit bippé.

# 4.2. Instructions de Tri Assisté (« Put-to-Light / Audio-Visual Sortation »)

À chaque bip d'un colis valide au poste de tri, l'écran et le haut-parleur du poste dictent immédiatement l'action à l'opérateur :

- **Cas 1 — Livraison Locale (Même Agence) :** Affiche en **VERT** : **METTRE DANS BAC : CIRCUIT 04 (SAHLOUL)**.

- **Cas 2 — Transit vers une Autre Agence (Linehaul) :** Affiche en **BLEU** : **METTRE DANS SAC : AGENCE TUNIS NORD (SAC \#L-SAC-902)**.

- **Cas 3 — Colis Annulé en route (ANNL) :** Hurle une **Alarme ROUGE** : **STOP ! COLIS ANNULÉ PAR LE MARCHAND — METTRE EN TRAVÉE RETOUR (Z-RET-MARCH)**.

- **Cas 4 — Adresse Modifiée / Reroutage SAV :** Affiche en **JAUNE** : **ADRESSE MODIFIÉE — IMPRIMER NOUVELLE ÉTIQUETTE COLLANTE AUTOMATIQUE**.

5\. PILIER 4 : Traction Inter-Agences & Gestion des Navettes (« Linehaul Management »)

Ce sous-système gère les camions navettes qui relient le Hub Central aux Agences Régionales pendant la nuit ou à la mi-journée.

# 5.1. Protocole d'Ensachage et de Scellage (L-SAC-...)

1.  **Ouverture du Contenant :** L'opérateur ouvre un sac virtuel lié à une destination unique (ex. Hub Sousse vers Agence Sfax).

2.  **Bippage & Verrouillage de Destination :** Chaque colis bippé est lié au sac L-SAC-... (capacité max paramétrable, ex. 35 petits colis par sac). Les colis Grand (hors gabarit sac) reçoivent un tag de transit individuel L-PAL-....

3.  **Fermeture & Numéro de Scellé :** À la fermeture du sac, l'opérateur saisit le numéro du plomb/scellé plastique et colle l'étiquette maîtresse L-SAC-... sur le sac.

4.  **Feuille de Traction (Linehaul Manifest) :**

    - Lorsque le camion navette part à 22h00, le TMS génère le **Bon de Traction Inter-Dépôts** qui liste : *Matricule du camion navette*, *Chauffeur Linehaul*, *Heure de départ*, *Nombre de sacs scellés (L-SAC) + Nombre de colis hors-gabarit (Grand)*.

    - Tous les colis contenus dans ces sacs passent en une fraction de seconde à l'état **TRNS (En Transit Inter-Dépôt)**.

# 5.2. Déchargement & Contrôle Contradictoire à l'Arrivée (RDEP)

- À l'arrivée à l'agence de destination à 06h00 :

  1.  **Scan niveau Sac :** Le magasinier scanne d'abord tous les codes-barres maîtres L-SAC-... au fur et à mesure qu'ils descendent du camion pour libérer le chauffeur de navette.

  2.  **Scan niveau Colis (Désensachage) :** Le magasinier ouvre chaque sac et bippe chaque colis S... pour le ventiler dans les bacs des circuits de livraison locaux. Le statut passe à **RDEP (Reçu Agence Destination)**.

  3.  **Détection automatique d'écart de navette :** Tout colis figurant dans un sac L-SAC-... au départ mais non bippé au désensachage sous 2 heures génère un ticket d'incident automatique **MANQUANT INTER-DÉPÔT** entre l'agence émettrice et l'agence réceptrice.

6\. PILIER 5 : Planification du Dernier Kilomètre, Runsheets & Exécution (« Last-Mile Engine »)

Chaque matin entre 07h00 et 08h30, le TMS Core transforme le stock de colis de l'agence (EDEP + RDEP + TNT1/2 programmés aujourd'hui + Lots retours PRTR) en feuilles de route optimisées (Runsheets R...).

# 6.1. Les 5 Règles Métier d'Affectation d'un Runsheet (R4568765437)

Avant de valider la création d'un Runsheet pour un livreur, le moteur TMS vérifie automatiquement **5 conditions bloquantes** : (Runsheet peut etre creer au nom d un chauffeur ou sans nom,le propritaire est celui qui va scanner le code a barre du runsheet

1.  **Vérification RH :** Le livreur n'est ni en congé, ni en arrêt maladie dans le Module 7.

2.  **Vérification Flotte :** Le véhicule rattaché au livreur est à l'état Actif (ni Entretien, ni Accidentée) dans le Module 4.

3.  **Vérification Débrief de la Veille (Anti-Cumul de Runsheets) :** **Règle critique (RG-TMS-DEB)** : Un livreur **ne peut pas** recevoir un nouveau Runsheet le matin si son Runsheet de la veille n'a pas été intégralement clôturé au Débrief Physique (Magasin) ET au Débrief Financier (Caisse). (Seul le Chef Dépôt avec mot de passe superviseur peut accorder une dérogation exceptionnelle).

4.  **Vérification d'Intégrité Multi-Cartons :** 100 % des cartons (1/3, 2/3, 3/3) doivent être présents dans l'agence.

5.  **Ordonnancement Géographique des Arrêts :** Le TMS trie les lignes du Runsheet Livreur.pdf et de l'App. Livreur dans l'ordre optimal des délégations/quartiers pour minimiser les kilomètres parcourus.

# 6.2. Boucle de Rétroaction en Direct pendant la Tournée (ENCR)

Pendant que le livreur est sur la route, le TMS Core maintient une synchronisation bidirectionnelle permanente :

- **De l'App. Livreur vers le TMS :** Chaque scan de livraison (LIVR), photo de chèque (Livré Chq), scan de colis d'échange (E...), ou échec motivé (TNT1) met à jour instantanément le tableau de bord du Chef Dépôt et du marchand.

- **Du Marchand / SAV vers le TMS (Live Rescue & Coupe-Circuit) :** Si le marchand modifie le montant COD, ajoute un 2e téléphone ou annule la livraison (ANNL), le TMS verrouille ou met à jour l'écran du livreur en moins de 2 secondes.

7\. PILIER 6 : Moteur du « Double Débrief » & Réconciliation de Fin de Journée

C'est le verrou de sécurité absolu de Droppex entre 16h30 et 19h30. Le TMS Core interdit qu'un livreur quitte le dépôt sans avoir équilibré **son équation physique** et **son équation financière**.

# 7.1. L'Équation Mathématique d'Équilibre d'un Runsheet (R...)

Pour tout Runsheet contenant **N_Sortis** colis au départ du matin, le TMS exige à 17h00 :

**N_Sortis = N_Livrés Espèces + N_Livrés Chèques + N_Retours Physiques Scannés au Magasin**

Et pour les expéditions de type Livraison + Échange livrées avec succès (**N_Échanges Livrés**) :

**N_Colis Retours Échange (E...) Scannés au Magasin = N_Échanges Livrés**

# 7.2. Séquence d'Exécution Verrouillée en 2 Postes

1.  **Poste 1 — Guichet Magasinier (Validation Physique) :**

    - Le magasinier bippe tous les colis non livrés rapportés par le livreur (TNT1, TNT2, Retour source), tous les échanges récupérés (E...) et tous les nouveaux colis ramassés en Pick-up (RAM).

    - **Orientation immédiate au bip de retour :** Lorsqu'un colis non livré est bippé par le magasinier, l'écran lui indique dans quel casier le ranger :

      - Si 1re ou 2e tentative : **RANGER EN CAGE INSTANCE (Z-INST-CAG)**.

      - Si 3e tentative échouée, Refus définitif (Retour source) ou Colis Annulé : **RANGER EN TRAVÉE RETOUR MARCHAND (Z-RET-MARCH)** (passe automatiquement à l'état PRTR).

    - Une fois que l'équation physique est à **Zéro Écart**, le TMS déverrouille l'accès au Poste 2 (Caissier).

2.  **Poste 2 — Guichet Caissier (Validation Financière) :**

    - Le caissier scanne le QR Code « Fast-Pass » du livreur.

    - Le TMS affiche la somme exacte d'espèces à percevoir (Somme des COD Espèces) et la liste des chèques physiques à récupérer (Somme des COD Chèques).

    - Dès validation du billetage et du pointage des chèques, les colis basculent à l'état **ENCS (Encaissé Dépôt)**, la caisse du livreur repasse à 0.000 DT et un reçu de décharge horodaté est édité.

8\. PILIER 7 : Logistique Inverse, Cycle des Échanges & Inventaire Tournant du Dépôt

# 8.1. Usine de Préparation des Retours Expéditeurs (PRTR vers RTRN vers REX)

Pour éviter que les retours ne s'accumulent dans les dépôts :

1.  **Regroupement Automatique par Marchand :** Dans la zone Z-RET-MARCH, le TMS regroupe virtuellement tous les colis en état PRTR (colis refusés/annulés) et tous les colis d'échange récupérés (E...) par compte expéditeur.

2.  **Création du Lot Retour (L-RET-...) :** Le magasinier sélectionne un marchand, bippe tous ses colis retours pour les ensacher ensemble, et génère l'étiquette de **Lot Retour L4568765437**.

3.  **Routage Retour :**

    - Si le marchand dépend de la même agence : le lot L-RET-... est affecté au Runsheet du livreur du secteur dès le lendemain matin (état RTRN).

    - Si le marchand dépend d'une autre agence (ex. colis non livré à Sfax qui doit retourner chez son expéditeur à Sousse) : le lot retour est d'abord acheminé par la navette Linehaul vers le Hub de Sousse avant d'être remis au livreur de Sousse.

4.  **Clôture Irrévocable par Code à 5 Lettres (REX) :** Le lot retour ne peut passer à l'état final Reçu Expéditeur (REX) que lorsque le livreur saisit le **Code à 5 lettres** détenu par le marchand.

# 8.2. L'Inventaire Quotidien de Sécurité du Dépôt (« Nightly Cage Audit »)

C'est l'outil qui garantit le **« Zéro Colis Perdu » (ISO 9001)** dans chaque agence Droppex :

- Chaque soir après la clôture des débriefs (ou chaque matin avant 07h00), le TMS connaît la liste théorique exacte des colis qui **doivent dormir physiquement dans le dépôt** (colis en EDEP, RDEP, TNT1/2 en cage d'instance, et PRTR en attente de retour).

- En 10 minutes, le magasinier passe avec sa douchette en mode **« Inventaire Flash Dépôt »** et bippe tous les colis présents sur les étagères.

- Le TMS affiche immédiatement le rapport d'écart :

  - **Colis Conformes :** Présents physiquement et attendus par le système.

  - **Colis Manquants au Dépôt :** Attendus par le système mais non bippés sur les étagères — Déclenche une recherche immédiate avant même que le client ne s'en aperçoive.

  - **Colis Orphelins / Intrus :** Présents physiquement sur l'étagère mais marqués par erreur dans un autre état ou destinés à une autre agence — Réintégrés immédiatement dans le bon flux de tri.

8\. PILIER 7 :

- search : permet de voir les informations et les etats au fil du temp d une reference de colis , reference plainte , réference d un lot … , reference d un runsheet

<img src="media/image2.png" style="width:12.33333in;height:11.41667in" />

- bulk update : permet de changer l etat de plusieur references a la fois

- <img src="media/image3.png" style="width:12.22917in;height:3.70833in" />

- terminate : permet de mettre dans la corbeille plusieur références et de les mettre dans l archive

- 

- remove state : permet de supprimer l etat d une reference

- Meme visuelle que search , mais elle permet de selectionner l etat que on veut supprimer

- parcel manifest : permet de montrer le dernier etat de plusieur references <img src="media/image1.png" style="width:21.33333in;height:6.28125in" />
