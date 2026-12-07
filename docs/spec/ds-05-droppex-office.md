**Réseau de Points Relais (PUDO), Guichets d'Expédition B2B/C2C & Centres de Sauvetage des Retours**

**Positionnement :** Le partenaire de proximité de choix pour les tâches liées à l'expédition, à la collecte et au retrait des colis, que ce soit pour une entreprise locale (B2B/E-Commerce) ou pour un usage personnel (C2C).

# 1. Vision Stratégique & Triple Rôle Métier d'un « Droppex Office »

Dans l'écosystème Droppex OS (V5.0), le Droppex Office est un commerce partenaire agréé (équipé d'un ordinateur/tablette, d'une imprimante ou douchette, et disposant d'une patente/RNE) rattaché à une Branche régionale Droppex.

Contrairement à un compte Dropship Lite/Pro classique qui n'expédie que sa propre marchandise, l'interface **Droppex Office** est conçue comme un **Terminal de Guichet Postal & Logistique Privé** remplissant **3 fonctions génératrices de revenus** :

- **Rôle 1 — Guichet d'Expédition de Passage (C2C & Proximité B2B) :** Un particulier ou un petit commerçant non abonné se présente au comptoir de l'Office pour envoyer un colis (avec ou sans Contre-Remboursement COD). L'agent Office saisit l'expédition via l'interface spécifique à **4 Blocs**, imprime le bordereau à **3 acteurs** (Office + Expéditeur + Destinataire) et remet un reçu au client déposant.

- **Rôle 2 — Point de Collecte & Dépôt Rapide pour E-Commerçants (Drop-off Hub) :** Les e-commerçants (Dropship Lite ou Pro) du quartier qui ne souhaitent pas attendre le passage du livreur de Pick-up peuvent déposer leurs colis déjà étiquetés directement au Droppex Office. L'agent Office scanne leur manifeste L... et valide la prise en charge immédiate.

- **Rôle 3 — Point de Retrait & Sauvetage des Livraisons Échouées (Point Garde / Consignee Pickup) :** Lorsqu'un destinataire final est absent de son domicile (TNT1) ou préfère récupérer son colis en point relais, le livreur dépose le colis au Droppex Office du quartier. Le destinataire vient récupérer son colis au comptoir contre paiement du COD et validation d'un code SMS (OTP), réduisant drastiquement le taux de retour vers les marchands. (elle est faisable seulement avec les colis valeur COD = 0)

# 2. Ouverture de Compte, Paramétrage Admin & Acteurs de l'Interface

## 2.1. Paramétrage d'un Droppex Office dans Access Management (Côté Admin)

Conformément au cahier des charges, la création d'un Office par l'administrateur Droppex recueille et verrouille les paramètres suivants :

- **Rattachement Opérationnel :** Branch (Agence Droppex responsable de la navette quotidienne de ramassage et de débrief de cet Office) et Livreur Attitré.

- **Identité Légale & Fiscale (Champs qui seront pré-remplis et grisés sur l'interface de l'Office) :**

  - Owner Name (Nom & Prénom du gérant)

  - Legal Name (Raison sociale officielle)

  - Business Name (Enseigne commerciale du Point Relais, ex. *Droppex Office Khezama*)

  - Patente, RNE, CIN

  - Governorate, Delegation, Postal Code, Address (avec coordonnées GPS exactes pour affichage sur la carte des points relais), Phone Number 1, Phone Number 2, Email.

- **Grille Tarifaire & Règles de Commissionnement de l'Office :**

  - Delivery Cost (TND) : Tarif de base pour un colis Petit. **Règle automatique du système :** Ajout automatique de **+3,000 DT pour Taille Moyenne** et **+6,000 DT pour Grande Taille**.

  - Return Cost (TND) : Tarif appliqué en cas de retour d'un colis non livré.

  - **Barème des Commissions Rétrocédées à l'Office :**

    - *Commission par Colis Créé au Guichet (C2C/B2B) :* ex. 1,500 DT / colis.

    - *Commission par Colis Déposé par un Marchand Dropship (Drop-off) :* ex. 0,500 DT / colis.

    - *Commission par Colis Remis à un Destinataire Final (Retrait Relais) :* ex. 1,000 DT / colis.

  - Plafond d'Encaissement Caisse Office (TND) : Limite maximale d'espèces que l'Office est autorisé à détenir avant passage obligatoire du livreur/collecteur Droppex.

## 2.2. Les Utilisateurs de l'Interface Droppex Office

- **Gérant de l'Office (Owner) :** Accès complet à tous les menus du guichet, à la caisse de l'Office, aux commissions, au menu Bank (virements des COD des clients de passage et commissions Office) et à la création de sous-utilisateurs guichetiers.

- **Agent de Guichet (Employé de l'Office) :** Accès opérationnel limité à la création de colis (4 cases), à l'impression des bordereaux/reçus, au scan de réception/retrait et à la clôture de sa caisse journalière (sans accès aux paramètres bancaires du gérant).

# 3. Architecture de Navigation de l'Interface « Droppex Office »

L'interface conserve la même ergonomie moderne et rapide que Dropship, enrichie des menus spécifiques à l'activité de Point Relais :

1.  Accueil / Dashboard Office (Statistiques Guichet, Stock en garde, *Caisse du jour (à Voir)* & Commissions)

2.  Créer Expédition Guichet (Interface Spécifique à 4 Cases)

3.  Dépôt Marchands & Demande de Pick-up (Manifeste L...)

4.  Stock Relais & Retrait Destinataire (Remise colis contre Code SMS & Encaissement COD)

5.  Flux Entrant (Réception des Retours au Guichet — Code à 5 Lettres REX)

6.  Suivi en Temps Réel (Diagramme + Carte)

7.  Caisse Guichet & Bank (Reversements COD, Commissions Office & Factures)

8.  Plainte et Suivi (P...)

9.  Importation Excel & Centre de Téléchargement

10. Gestion Utilisateurs Guichet & Notifications

# 4. MODULE 1 : Le Menu « Créer Expédition » Spécifique à 4 Blocs (et Bordereau à 3 Acteurs)

C'est la différence structurelle majeure exigée dans vos spécifications : **sur le menu Créer Colis de Droppex Office, l'interface affiche 4 encadrés (cases) au lieu de 3**.

## 4.1. Structure Détaillée de l'Écran « Créer Colis — Droppex Office » (Les 4 Cases)

| Bloc sur l'Écran                          | Statut des Champs                                                      | Liste Exacte des Champs & Règles de Validation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|-------------------------------------------|------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **CASE 1 : OFFICE (Partenaire Relais)**   | **Champs en GRIS NON MODIFIABLES (Lecture seule)**                     | Pré-rempli automatiquement depuis la session de l'Office connecté :• **Nom & Prénom (Owner Name)** et **Enseigne de l'Office**• **Numéro de Téléphone Office**• **Adresse complète (Gouvernorat, Délégation, Rue)**• **Numéro de Patente / RNE**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **CASE 2 : EXPÉDITEUR (Client Déposant)** | **Interface à remplir par l'agent (Obligatoire)**                      | Identifie la personne physique ou morale qui dépose le colis au comptoir :• **Numéro Mobile Expéditeur (8 chiffres)** *(Astuce : Dès la saisie du numéro, si ce client est déjà venu à l'Office, ses coordonnées se remplissent automatiquement !)*• **Nom & Prénom (ou Raison Sociale) de l'Expéditeur**• **Numéro CIN ou Matricule Fiscal (Obligatoire pour la sécurité légale des envois de passage)**• **Gouvernorat, Délégation & Adresse de l'Expéditeur** (en cas de retour)• **Mode de reversement souhaité si COD :** *Retrait espèces au guichet de l'Office* OU *Virement sur RIB de l'expéditeur*.                                                                                                                                                                                                                                                 |
| **CASE 3 : DESTINATAIRE**                 | **Interface à remplir (Identique à Dropship)**                         | • **Numéro Mobile 1 (Obligatoire — 8 chiffres)**• **Numéro Mobile 2 (Optionnel)**• **Nom & Prénom du Destinataire**• **Gouvernorat (Liste)** & **Délégation (Liste)**• **Note adresse (Champ libre détaillé)**• **Mode de livraison :** *À domicile* OU *Retrait dans un autre Droppex Office de destination*.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **CASE 4 : EXPÉDITION & TARIFICATION**    | **Interface à remplir (Identique à Dropship + Mode Paiement Guichet)** | • **Contre remboursement (COD en TND) :** Montant de la marchandise à encaisser à la livraison (0,000 DT s'il s'agit d'un envoi simple sans COD).• **Taille (Liste) :** Petit (Tarif base), Moyen (**+3,000 DT auto**), Grand (**+6,000 DT auto**).• **Frais de livraison TND (\*) :** Affiché automatiquement.• **Qui paie les frais de livraison ?** : *Payé comptant au guichet par l'Expéditeur (Prépayé)* OU *À la charge du Destinataire (Inclus dans le COD)*.• **Service (Liste) :** Livraison, Livraison + échange, Récupération.• **Nombre de cartons (Liste) :** Génère le nombre de bordereaux avec marquage clair **1/3**, **2/3**, **3/3**.• **Type (Liste) :** *Cosmétique, Textile, Article maison, Article bébé, Documents, Autre*.• **Remarque** & Case à cocher **Assurance Premium (+10 DT TTC)** avec Pop-up de confirmation obligatoire. |

## 4.2. Spécification du Bordereau Imprimé depuis Droppex Office (et Reçu Déposant)

Conformément à votre exigence stricte, le **Bordereau PDF (S4568765437)** généré depuis un compte Droppex Office comporte obligatoirement les 3 entités distinctes + un **Talon Reçu de Dépôt** :

1.  **En-tête Officiel Droppex + Encadré « DROPPEX OFFICE ÉMETTEUR » :**

    - Affiche clairement : **Nom & Prénom / Enseigne de l'Office, Numéro de téléphone de l'Office, Adresse complète de l'Office et Numéro de Patente / RNE**.

2.  **Encadré « EXPÉDITEUR » :**

    - Affiche : **Nom & Prénom du client déposant, Téléphone, Gouvernorat/Délégation**.

3.  **Encadré « DESTINATAIRE » :**

    - Affiche en grand format : **Nom & Prénom, Téléphone 1 & 2, Gouvernorat, Délégation, Note adresse**.

4.  **Zone Technique & Financière :**

    - Code-barres 1D S4568765437 + **QR Code Hors-Ligne**, Marquage Multi-carton (1/3, 2/3, 3/3), Type de Service (Livraison / Livraison + Échange), Indicateur Assurance Premium, et **Montant Total à Encaisser à la Livraison (TND)**.

5.  **Talon Détachable en Bas de Page A4 (« Reçu de Dépôt Expéditeur — Droppex Office ») :**

    - Lorsque l'agent imprime sur feuille A4, le tiers inférieur de la feuille constitue le **Reçu Officiel de Dépôt** tamponné par l'Office et remis au client de passage (mentionnant la référence S4568765437, la date/heure, le montant des frais payés au guichet et le montant COD attendu).

# 5. MODULE 2 : Collecte au Guichet, Dépôt Marchands & Demande de Pick-up (END)

Chaque jour, le livreur Droppex affecté au secteur passe au Droppex Office pour ramasser les colis collectés au guichet.

## 5.1. Réception des Colis pré-étiquetés des E-Commerçants du Quartier (Drop-off)

- Un marchand Dropship Lite ou Pro du quartier apporte 10 colis déjà munis de leurs bordereaux S... et de son manifeste L....

- L'agent Droppex Office ouvre l'onglet **« Réception Dépôt Marchand »** et scanne le code-barres du manifeste L... (ou des 10 colis).

- **Effet immédiat :**

  - Le marchand reçoit un SMS/Notification de confirmation de dépôt en point relais.

  - Le compteur de commission de l'Office est crédité pour la prestation de collecte.

## 5.2. Génération du Manifeste d'Enlèvement de l'Office (Demande de Pick up)

1.  En début d'après-midi (ou avant le passage programmé de la navette Droppex), l'agent de l'Office ouvre le menu **4 - Demande de Pick up**.

2.  Il sélectionne tous les colis créés à son guichet (EXCR) et clique sur **\[Générer le Manifeste d'Enlèvement Office\]**.

3.  Le système génère le manifeste **L4568765437** pour impression.

4.  Seuls les colis sélectionnés passent à l'état **Enlèvement demandé (END)** et deviennent visibles sur Active Parcel et sur l'App. Livreur du chauffeur de la zone.

5.  Lorsque le livreur arrive à l'Office, il scanne le manifeste L4568765437, signe le manifeste papier (et numérique) et embarque les colis vers le Hub Droppex.

# 6. MODULE 3 : Gestion du Stock Relais, Retrait Destinataire & Flux des Retours (REX)

Ce module gère tous les colis **entrants** dans le Droppex Office (soit pour être retirés par un destinataire final du quartier, soit pour être rendus à un expéditeur).

## 6.1. Réception et Remise d'un Colis à un Destinataire Final (Retrait Point Relais)

1.  **Entrée en Stock Office :** Le livreur Droppex dépose à l'Office les colis adressés au point relais (ou redirigés suite à un échec à domicile). L'agent Office les scanne : leur statut passe à **Disponible au Droppex Office \[Nom\]**.

2.  **Notification Automatique au Destinataire :** Le destinataire final reçoit un SMS/WhatsApp : *« Votre colis Droppex \#S4568765437 est disponible au Droppex Office \[Nom & Adresse, Horaires\]. Montant à payer : \[X\] DT. Code de retrait : \[4 chiffres\]. »*

3.  **Remise au Guichet & Encaissement :**

    - Le destinataire se présente au comptoir. L'agent Office clique sur **\[Remettre au Client\]**, saisit le code de retrait à 4 chiffres (ou le numéro de CIN du client) et encaisse le montant COD en espèces (ou en chèque Livré Chq avec photo).

    - Le colis passe immédiatement à l'état **Livré en Point Relais (LIVR)** et l'expéditeur reçoit sa notification de livraison réussie !

## 6.2. Menu « Flux Entrant » (Restitution des Retours et Échanges à l'Office — État REX)

Pour les colis expédiés depuis l'Office qui n'ont pas pu être livrés (ou les articles récupérés en échange Livraison + Échange), le retour suit le protocole sécurisé du Menu 5 — Flux Entrant (Mes retours) :

1.  L'écran affiche la liste des lots retours en transit vers l'Office (Identifiant Retour, Date, Total colis, Statut : Préparation retour expéditeur / Retour en transit, Boutons \[ACCEPTER LE LOT\] et \[DÉTAILS\]).

2.  Lorsque le livreur apporte le lot retour au comptoir de l'Office, le gérant de l'Office vérifie le contenu, clique sur \[ACCEPTER LE LOT\] et communique au livreur la référence de validation à 5 lettres générée par le système.

3.  Les colis passent de Retour en transit (RTRN) à Reçu expéditeur / Reçu Office (REX).

4.  Remise finale au client déposant de passage : Le client de passage qui avait envoyé le colis depuis l'Office reçoit un SMS l'invitant à venir récupérer son colis retour au comptoir de l'Office contre signature d'un bon de restitution.

# 7. MODULE 4 : Caisse Guichet, Reversement au Livreur, Commissions & Menu Bank

Comme un Droppex Office manipule de l'argent liquide (frais d'envoi payés au comptoir + COD encaissés lors des retraits en point relais + COD à reverser aux déposants de passage), sa comptabilité est totalement automatisée et transparente.

## 7.1. Écran « Ma Caisse Guichet Quotidienne »

L'agent Office voit en temps réel 3 compteurs financiers distincts :

1.  **Encaissements pour le compte de Droppex (Dette Caisse Office envers Droppex) :**

    - Somme des frais de livraison payés comptant au guichet par les clients de passage + Somme des COD encaissés sur les colis retirés en point relais par les destinataires.

    - **Débrief Caisse Office avec le Livreur / Collecteur :** Lors de son passage quotidien, le livreur (ou collecteur agence) récupère les espèces encaissées par l'Office contre validation d'un QR Code de débrief Office, remettant le compteur d'espèces à 0,000 DT.

2.  **COD Disponible à Reverser aux Expéditeurs de Passage :**

    - Lorsqu'un particulier (C2C) a expédié un colis contre remboursement depuis l'Office et que ce colis a été livré et encaissé par Droppex (ENCS), le montant Net COD est soit viré directement sur le RIB du particulier par la Finance Droppex, soit mis à disposition pour paiement au guichet de l'Office contre code SMS et signature d'un **Reçu de Paiement Expéditeur**.

3.  **Portefeuille de Commissions de l'Office (Mes Gains Partenaire) :**

    - Affiche jour par jour et mois par mois le cumul des commissions gagnées par le Droppex Office sur chaque colis créé, collecté ou remis.

    - Dans le menu **7 - Bank**, le gérant de l'Office consulte ses états de commissions validés par la Finance Droppex, télécharge sa facture de commission et clique sur **\[Demander un virement\]** (ou compense automatiquement ses commissions avec les frais encaissés au guichet selon l'option choisie par la Direction Financière).

# 8. MODULE 5 : Plaintes & Suivi (P...), Sous-Utilisateurs & Notifications

1.  **Menu 6 - Plainte et suivi :**

    - Permet à l'agent Droppex Office d'ouvrir et suivre une réclamation **P4568765437** pour le compte d'un de ses clients déposants (*Perte, Endommagement visible, Retard de livraison, Retard paiement, Changement adresse / num mobile, Comportement employé, Pick up non collecté, Échange non reçu, Annulez la livraison*) avec suivi des 3 états (Plainte prise en charge, Résolution en cours, Plainte résolue).

2.  **Menu Gestion Utilisateur :**

    - Le propriétaire de l'Office peut créer un compte pour son employé de comptoir et définir ses permissions (ex. autoriser Créer Expédition et Demande Pick up, mais masquer le menu Bank et les commissions globales de l'Office).

3.  **Menu 10 - Notifications :**

    - Alertes en temps réel lorsqu'un colis expédié depuis l'Office est livré, lorsqu'un lot retour est en transit vers l'Office, ou lorsqu'un livreur est en approche pour le ramassage quotidien.
