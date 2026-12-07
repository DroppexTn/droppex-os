Ce document constitue le cahier des charges granulaire du **Module 4 (Gestion de Flotte, Entretien, Amendes & Carburant)** de **Droppex OS (V5.0)**. Il élimine les erreurs de calcul de consommation constatées dans les versions précédentes, automatise la collecte kilométrique depuis l'Application Livreur, verrouille l'affectation des véhicules en panne ou non assurés sur les Runsheets, et relie directement les dépenses de réparation et les amendes routières aux modules Finance et Ressources Humaines (Paie).

# 1. Acteurs du Module & Matrice des Permissions Flotte

Quatre profils principaux interagissent avec le module de Gestion de Flotte :

- **Gestionnaire du Parc Automobile (Fleet Manager - Siège) :** Administre l'ensemble de la flotte nationale (toutes branches confondues), met à jour les prix officiels des carburants, gère le référentiel des fournisseurs (mécaniciens, électriciens, vendeurs de pièces, assurances), planifie les entretiens préventifs/curatifs et impute les amendes routières.

- **Chef Dépôt (Responsable d'Agence Régionale) :** Visualise et gère uniquement les véhicules rattachés à sa propre branche. Il supervise ou valide la saisie quotidienne du kilométrage et du carburant de ses camions/fourgonnettes et déclare les pannes ou sinistres locaux.

- **Livreur / Chauffeur (via App. Livreur) :** Saisit et photographie son compteur kilométrique à la prise de service (« Morning Start »), enregistre ses pleins de carburant en route avec photo du reçu, et signale les anomalies mécaniques en 1 clic.

- **Service Financier & RH :** Consulte les coûts d'entretien (pièces + main-d'œuvre) pour le règlement des fournisseurs et récupère automatiquement les amendes routières validées pour retenue sur salaire ou déduction sur le décompte des sous-traitants.

- L admin : avoir tout type d acses

| Sous-Module / Action Système                       | Gestionnaire Parc (Siège)     | Chef Dépôt (Branche)          | Livreur (App. Livreur) | Finance & RH       |
|----------------------------------------------------|-------------------------------|-------------------------------|------------------------|--------------------|
| **4.1. Configuration Prix Carburant & Paramètres** | Complet (Lecture/Écriture)    | Lecture seule                 | Masqué                 | Lecture seule      |
| **4.2. Référentiel des Fournisseurs Auto**         | Complet (Création/Édition)    | Proposition / Lecture         | Masqué                 | Lecture & Paiement |
| **4.3. Gestion du Parc Véhicules & Documents**     | Complet (Toutes branches)     | Lecture/Écriture (Sa branche) | Check-in QR Véhicule   | Lecture seule      |
| **4.4. Entretiens, Réparations & Sinistres**       | Complet (Validation coûts)    | Déclaration panne & suivi     | Signalement express    | Contrôle factures  |
| **4.5. Suivi Quotidien Carburant & Kilométrage**   | Audit global & Anomalies      | Saisie & Validation branche   | Saisie Km + Photo reçu | Audit coûts        |
| **4.6. Gestion des Amendes & Imputation Paie**     | Saisie & Imputation chauffeur | Consultation (Sa branche)     | Notification sur App   | Retenue sur Paie   |

# 2. Sous-Module 4.1 : Tableau de Bord Flotte & Configuration Générale

## 2.1. Description de l'Écran « Tableau de Bord Santé & Performance Flotte »

Accessible dès l'ouverture du module, ce cockpit affiche en temps réel (filtrable par Branche, par Type de véhicule et par Période) :

1.  **Disponibilité Opérationnelle du Parc (Jauge en Temps Réel) :**

    - **Véhicules Actifs (En circulation / Prêts) :** Nombre et % de la flotte disponible pour les Runsheets du jour.

    - **Véhicules en Entretien (ENTRETIEN) :** Immobilisés au garage (verrouillés automatiquement sur l'écran de dispatch des Runsheets).

    - **Véhicules Accidentés (ACCIDENTEE) :** En attente d'expertise ou de réparation lourde.

2.  **Indicateurs Clés de Performance (KPIs Financiers & Techniques) :**

    - **Kilométrage Total Parcouru** (Jour / Semaine / Mois) sur l'ensemble des branches.

    - **Consommation Moyenne Globale (en Litres / 100 Km)** et **Coût Moyen au Kilomètre (en DT / 100 Km)**.

    - **Coût Total des Entretiens & Réparations du Mois** (ventilé entre Coût Pièces et Coût Main-d'œuvre).

    - **Total des Amendes Routières du Mois** (Nombre d'infractions et montant en DT).

3.  **Centre d'Alertes Préventives & Légales (Bandeau Prioritaire Rouge/Orange) :**

    - Alertes d'échéance à **J-15** et **J-3** pour : *Expiration Police d'Assurance*, *Expiration Visite Technique*, *Taxe de Circulation (Vignette)*.

    - Alertes techniques basées sur le compteur kilométrique : *Vidange moteur imminente (seuil à -500 km de l'échéance)*, *Changement kit distribution / plaquettes / pneumatiques*.

    - Alertes d'anomalies carburant : *Véhicules dépassant le seuil de consommation normal de plus de 20 %*.

## 2.2. Paramétrage Global des Prix des Carburants

Pour garantir l'exactitude mathématique des calculs de consommation sur toutes les agences sans ressaisie manuelle du prix au litre :

- L'écran **« Configuration & Administration Flotte »** permet au Gestionnaire du Parc de mettre à jour les 3 tarifs officiels en vigueur en Tunisie (en Dinars avec 3 décimales) :

  - **Prix Litre Essence (DT)** (ex. 2,525 DT)

  - **Prix Litre Gasoil Ordinaire (DT)** (ex. 2,205 DT)

  - **Prix Litre Gasoil 50 Sans Soufre (DT)** (ex. 2,425 DT)

- **Historisation des tarifs :** Chaque modification de prix est horodatée. Lorsqu'un plein est saisi à une date donnée, le système applique automatiquement le tarif officiel du type de carburant rattaché à la fiche du véhicule à cette date précise.

# 3. Sous-Module 4.2 : Gestion du Répertoire Fournisseurs (Gestion Fournisseur)

Ce sous-module structure tous les prestataires externes intervenant sur le parc automobile de Droppex afin d'interdire les dépenses non tracées.

## 3.1. Formulaire « Nouveau Fournisseur » & Grille de Gestion

Chaque fiche fournisseur comporte obligatoirement les champs suivants :

1.  **Nom / Raison Sociale du Fournisseur** (ex. *Garage Moderne Sousse*, *Société Tunisienne Pièces Auto*, *Assurances Maghrebia*).

2.  **Type de Fournisseur (Liste déroulante stricte) :**

    - Mécanicien (Garage mécanique générale)

    - Électricien (Électricité et diagnostic auto)

    - Pièces Auto (Magasin ou distributeur de pièces de rechange et pneumatiques)

    - Assurance (Compagnie ou courtier d'assurance)

    - Tôlerie & Peinture / Lavage & Pneumatique / Station-Service Partenaire

3.  **RNE ou Patente (Matricule Fiscal) :** Champ obligatoire pour la conformité fiscale des factures d'achat et l'application de la retenue à la source.

4.  **Coordonnées Complètes :** Adresse, Ville / Gouvernorat, Code Postal, Nom du Contact (Interlocuteur), Tél 1 (obligatoire, 8 chiffres), Tél 2, Email, et Site Web.

5.  **Actions sur la liste :** Boutons \[Ajouter\], \[Modifier\], \[Supprimer / Archiver\], et consultation du **Chiffre d'affaires cumulé engagé avec ce fournisseur** (somme de toutes les pièces ou prestations commandées chez lui).

# 4. Sous-Module 4.3 : Référentiel des Véhicules (Gestion Véhicule) & Coffre-Fort Documentaire

## 4.1. Fiche Détaillée d'un Véhicule

Chaque véhicule de la flotte (ou véhicule de sous-traitant régulier) possède une fiche d'identité complète :

- **Identification & Affectation :**

  - Matricule (Plaque d'immatriculation) : Format standardisé tunisien (ex. 205 TU 1494) + Code interne rapide (ex. DOKKER-04).

  - Branche / Département d'affectation : Agence de rattachement (ex. *Dépôt Sousse*, *Agence Tunis*, *Département Commercial*, *Département Technique*).

  - Type de Propriété / Contrat : Liste déroulante (Livreur Interne / Flotte Propre Droppex ou Sous-traitant).

  - Catégorie de Véhicule : Liste (Fourgonnette, Camion, Voiture Commerciale). Cette donnée détermine la capacité d'emport maximale lors de la création des Runsheets dans le Module 2.

  - Conducteur Attitré : Sélectionné depuis la base des livreurs/employés actifs de la branche.

- **Caractéristiques Techniques & État :**

  - Marque (ex. *PEUGEOT*, *DACIA*, *CITROËN*, *FIAT*) & Modèle (ex. *PARTNER*, *DOKKER*, *BERLINGO K9*, *308*, *508*).

  - Type de Carburant : Liste (Essence, Gasoil, Gasoil 50) — lie automatiquement le véhicule au bon tarif au litre pour le calcul de consommation.

  - Consommation Cible Constructeur (L/100 Km) : Seuil de référence (ex. 6,5 L/100 km pour un Dacia Dokker Gasoil) utilisé pour détecter les surconsommations anormales.

  - Date de Mise en Circulation & Kilométrage Initial à l'Acquisition.

  - Kilométrage Actuel Compteur : Mis à jour automatiquement à chaque saisie quotidienne.

  - État Opérationnel (Liste) :

    - **Actif** : Autorisé à rouler et à recevoir des Runsheets.

    - **Entretien** : Immobilisé pour maintenance (bloqué au dispatch).

    - **Accidentée** : Immobilisé suite à sinistre (bloqué au dispatch).

## 4.2. Gestion Documentaire & Alertes d'Expiration

Chaque fiche véhicule intègre un onglet **« Documents Légaux & Échéances »** permettant de téléverser les scans PDF/Photos et de suivre les dates de validité :

1.  **Certificat d'Immatriculation (Carte Grise) :** Numéro + Fichier joint.

2.  **Police d'Assurance :** Fournisseur Assurance (lié au Sous-Module 4.2), Numéro de police, **Date d'expiration**, Coût annuel, Scan de l'attestation.

3.  **Certificat de Visite Technique :** Date de dernière visite, **Date d'expiration**.

4.  **Taxe de Circulation (Vignette) & Autorisation de Transport :** Date d'échéance.

- **Règle de Verrouillage Sécurité (RG-FLT-01) :** Si la date d'expiration de l'assurance ou de la visite technique est dépassée, le véhicule affiche un badge rouge **DOCUMENT EXPIRÉ** sur l'écran du Chef Dépôt et du Super Admin.

# 5. Sous-Module 4.4 : Entretiens, Réparations & Coût de Revient (Entretien et Réparation)

Ce menu permet au Gestionnaire du Parc de suivre l'historique mécanique complet de chaque véhicule et de maîtriser la séparation entre le coût des pièces achetées et le coût de la main-d'œuvre.

## 5.1. Fonctionnement de l'Écran « Entretien et Réparation »

1.  L'écran principal affiche la liste de tous les véhicules du parc avec un filtre rapide par Branche, État et Matricule.

2.  Lorsque le Gestionnaire du Parc clique sur un véhicule (ex. 205 TU 1494 / Dacia Dokker), son **Carnet de Santé Mécanique** s'ouvre et affiche le tableau historique de toutes ses interventions passées ainsi qu'un bouton **\[+ Ajouter une Intervention / Réparation\]**.

## 5.2. Tableau & Formulaire d'Enregistrement d'une Intervention

Chaque ligne d'intervention enregistre avec précision :

| Champ / Colonne                     | Type & Source de Données        | Règle Métier & Détails                                                                                                                                                                              |
|-------------------------------------|---------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **1. Date d'Intervention**          | Date (Calendrier)               | Date d'entrée ou de réalisation de la réparation.                                                                                                                                                   |
| **2. Kilométrage à l'Intervention** | Numérique (Km)                  | Pré-rempli avec le dernier kilométrage connu. Permet de calculer le prochain seuil de vidange (ex. +10 000 km).                                                                                     |
| **3. Type d'Intervention**          | Liste + Texte libre             | Catégorie normalisée (*Vidange & Filtres*, *Freinage / Plaquettes*, *Embrayage*, *Pneumatiques*, *Batterie / Électricité*, *Distribution*, *Réparation Collision*) + Description libre des travaux. |
| **4. Fournisseur Pièce**            | Liste déroulante (Fournisseurs) | Sélection du magasin de pièces auto (ou Aucun si main-d'œuvre seule).                                                                                                                               |
| **5. Coût Pièces (TND)**            | Montant (0.000 DT)              | Montant TTC/HT figurant sur la facture du fournisseur de pièces + Upload photo/PDF du bon de livraison ou facture.                                                                                  |
| **6. Fournisseur Main-d'Œuvre**     | Liste déroulante (Fournisseurs) | Sélection du garage Mécanicien / Électricien / Tôlier ayant réalisé la pose.                                                                                                                        |
| **7. Coût Main-d'Œuvre (TND)**      | Montant (0.000 DT)              | Coût de la prestation de service du mécanicien + Upload du bon d'intervention.                                                                                                                      |
| **8. Coût Total Intervention**      | Calculé automatiquement         | Coût Pièces + Coût Main-d'Œuvre (en TND).                                                                                                                                                           |

- **Automatisation du Cycle d'Immobilisation :** Lorsqu'une réparation lourde est ouverte avec le statut *« En cours au garage »*, l'état du véhicule bascule automatiquement sur **Entretien**. Dès que le Gestionnaire du Parc clôture la fiche d'intervention, le véhicule repasse automatiquement à l'état **Actif**.

# 6. Sous-Module 4.5 : Suivi Quotidien du Carburant & Formules Mathématiques Corrigées

Ce sous-module est partagé entre le module **Gestion de Flotte** (vue globale Siège) et le module Opérations (vue locale du Chef Dépôt filtrée strictement sur les véhicules de sa propre branche).

## 6.1. Correction de l'Anomalie Mathématique & Verrous de Saisie

Dans l'ancienne version (V4.0), la formule divisait directement le montant en Dinars par les kilomètres pour obtenir des litres, et acceptait un Kilométrage Hier = 0 produisant un écart aberrant de 328 756 km en une seule journée.  
Dans **Droppex OS V5.0**, le moteur applique **4 règles mathématiques strictes et verrouillées** :

1.  **Verrouillage du Kilométrage (RG-CARB-01) :**

    - Le champ Kilométrage Hier est **verrouillé en lecture seule** : il reprend automatiquement le Kilométrage Aujourd'hui validé la veille (ou le kilométrage initial de la fiche véhicule lors de la toute première saisie).

    - Le champ Kilométrage Aujourd'hui doit obligatoirement vérifier :  
      > **Kilométrage Aujourd'hui \> Kilométrage Hier**

    - Si la distance calculée dépasse 1 000 km en une seule journée (erreur de frappe probable d'un chiffre supplémentaire), une fenêtre d'alerte bloque la validation et exige une confirmation avec photo du compteur.

2.  **Formule 1 — Kilométrage Parcouru (en Km) :**  
    > **Kilométrage Parcouru = Kilométrage Aujourd'hui - Kilométrage Hier**

3.  **Formule 2 — Volume de Carburant Consommé (en Litres) :**  
    > Le système divise le montant payé (en DT) par le prix unitaire du litre configuré au Sous-Module 4.1 selon le type de carburant du véhicule (Essence, Gasoil, ou Gasoil 50) :  
    > **Litres Consommés = Montant Carburant (DT) / Prix Officiel du Litre (DT)**

4.  **Formule 3 — Consommation Moyenne aux 100 Km (Litre / 100 Km) :**  
    > **Litre / 100 Km = (Litres Consommés / Kilométrage Parcouru) × 100**

5.  **Formule 4 — Coût Financier aux 100 Km (Frais / 100 Km en DT) :**  
    > **Frais / 100 Km (DT) = (Montant Carburant (DT) / Kilométrage Parcouru) × 100**

## 6.2. Structure du Tableau Quotidien « Carburant » (Vue Chef Dépôt & Vue Flotte)

Le tableau quotidien affiche uniquement les véhicules de la branche du Chef Dépôt connecté (ou toute la flotte pour le Super Admin) avec un exemple concret de calcul corrigé (en prenant un Gasoil à 2,205 DT/Litre) :

| Matricule       | Voiture         | Chauffeur   | Km Hier (Verrouillé) | Km Aujourd'hui (Saisi/App) | Montant (DT) | Km Parcouru (Calculé) | Litres (Calculé) | Litre / 100 Km  | Frais / 100 Km (DT) | Statut / Alerte               |
|-----------------|-----------------|-------------|----------------------|----------------------------|--------------|-----------------------|------------------|-----------------|---------------------|-------------------------------|
| **205 TU 1494** | Dacia Dokker    | Lotfi Amri  | 300 000              | 300 280                    | 50,000 DT    | **280 Km**            | 22,68 L          | **8,10 L/100**  | **17,857 DT**       | Normal (Vert)                 |
| **133 TU 9203** | Berlingo K9     | Ahmed Mehri | 328 500              | 328 756                    | 30,000 DT    | **256 Km**            | 13,61 L          | **5,31 L/100**  | **11,719 DT**       | Économique (Vert)             |
| **244 TU 3117** | Peugeot Partner | Sami Tounsi | 142 000              | 142 150                    | 45,000 DT    | **150 Km**            | 20,41 L          | **13,61 L/100** | **30,000 DT**       | **Anomalie \> Seuil (Rouge)** |

## 6.3. Gestion des Cartes Carburant (Agil / Total / Shell / Oilibya) & Alimentation Mobile

- **Double canal de saisie :**

  - *Canal Automatique (Recommandé) :* Le livreur saisit son kilométrage et photographie son ticket de caisse carburant directement dans l'App. Livreur (Module 5 de l'application). Le Chef Dépôt n'a plus qu'à vérifier la photo et cliquer sur \[Valider la ligne\].

  - *Canal Manuel Dépôt :* Le Chef Dépôt saisit Km Aujourd'hui et Montant sur son tableau en fin de journée.

- **Suivi des Cartes Carburant Prépayées :** Possibilité d'associer chaque véhicule à un numéro de carte carburant électronique, de suivre le plafond mensuel de la carte et de rapprocher le relevé mensuel du pétrolier avec les saisies quotidiennes des Chefs Dépôt.

# 7. Sous-Module 4.6 : Gestion des Amendes Routières & Imputation RH (Gestion des Amendes)

Ce sous-module permet de suivre toutes les infractions au code de la route (radars automatiques, stationnement, contrôle routier, défaut de documents), d'identifier les conducteurs récidivistes et d'automatiser la retenue financière.

## 7.1. Écran « Registre des Amendes & Infractions »

Lors de la réception d'un avis de contravention ou d'un PV sur un véhicule de Droppex, le Gestionnaire du Parc clique sur **\[+ Enregistrer une Amende\]** :

1.  **Matricule du Véhicule** (ex. 205 TU 1494).

2.  **Date & Heure Exacte de l'Infraction** (telle qu'indiquée sur le PV ou le radar).

3.  **Identification Automatique du Conducteur Responsable :**

    - Dès que le matricule et la date/heure sont saisis, le système interroge l'historique des **Runsheets (R...)** et du **Check-in App Livreur** pour afficher automatiquement : *« Conducteur en service sur ce véhicule le \[Date\] à \[Heure\] : **Lotfi Amri** (Runsheet \#R100042) »*.

4.  **Détails de l'Amende :**

    - Numéro du PV / Référence Infraction

    - Type d'Infraction : *Excès de vitesse (Radar)*, *Stationnement interdit / Fourrière*, *Téléphone au volant*, *Franchissement feu rouge / Stop*, *Surcharge*, *Défaut de papiers (Imputable Droppex)*.

    - Montant de l'Amende (TND) (ex. 60,000 DT).

    - Preuve Scannée : Photo ou PDF de l'avis d'amende.

5.  **Décision d'Imputation Financière (Case à cocher) :**

    - **Option A — Imputable au Chauffeur (Faute de conduite) :** Envoie instantanément une notification sur l'App. Livreur du chauffeur avec la photo du PV et crée une ligne de **Retenue sur Salaire / Déduction Sous-Traitant** dans le **Module 7 (RH & Paie)** pour le mois en cours.

    - **Option B — Prise en charge par Droppex :** Utilisée uniquement si l'amende résulte d'une contrainte opérationnelle validée par la direction.

    - Option C **— prise en charge hybride avec une case demontrant le montant prix en charge par droppex**

## 7.2. Score de Conduite & Détection des Conducteurs Récidivistes

- Un tableau de synthèse **« Sécurité Routière & Récidivistes »** classe les chauffeurs selon :

  - Le nombre d'amendes reçues sur les 6 derniers mois.

  - Le nombre d'accrochages / sinistres responsables déclarés.

  - La surconsommation moyenne de carburant (conduite agressive).

- **Alarme Récidiviste :** Dès qu'un conducteur atteint **3 infractions** sur un trimestre, une alerte automatique est transmise au **Directeur des Ressources Humaines** et au **Chef Dépôt** pour déclencher un entretien disciplinaire ou suspendre la prime de bonne conduite.
