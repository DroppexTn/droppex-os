**Positionnement :** Le Cœur de Pilotage Centralisé (ERP / TMS Interne) unifiant la Direction Générale, les Opérations Hub & Agences, la Finance COD, la Gestion de Flotte, le Service Client, le CRM Commercial ISO 9001 et les Ressources Humaines.

Ce document complète les spécifications de Dropship Pro Sender V5.0 et de l'Application Livreur V5.0 en définissant le Back-Office central de Droppex. Il corrige les silos opérationnels et automatise le contrôle financier, physique et humain sur l'ensemble des agences régionales.

# MODULE 1 : Tour de Contrôle Direction (« Super Admin Dashboard »)

Le tableau de bord principal (Home Super Admin) passe d'un affichage passif de compteurs à un **cockpit décisionnel en temps réel** filtrable par période, par agence (Branche) et par portefeuille commercial.

## 1.1. Les Indicateurs Clés (KPIs Temps Réel)

- **Flux Opérationnels :**

  - **Pick-up of the Day (RAM) :** Nombre de colis collectés aujourd'hui vs nombre de colis en attente de ramassage (END).

  - **In Transit Today (TRNS / ENCR) :** Colis en mouvement inter-dépôts et en cours de livraison sur les Runsheets actifs.

  - **Delivered Yesterday & This Month (LIVR) :** Volume livré et taux de réussite net (% Livré vs % Retour).

  - **Outstanding Shipments (Colis en Souffrance \> 48h) :** Alerte rouge clignotante sur les colis bloqués en dépôt sans tentative de livraison ou sans retour programmé.

  - **Lost This Month (PERDU) :** Compteur qualité ISO 9001 des colis déclarés perdus ou endommagés avec valeur financière associée.

- **Flux Financiers & Comptes :**

  - **DailyCash (Caisse Journalière Consolidée) :** Somme exacte des espèces et chèques encaissés par les caissiers des dépôts aujourd'hui vs somme encore entre les mains des livreurs sur la route.

  - **Daily Active Accounts :** Nombre d'e-commerçants ayant généré un manifeste aujourd'hui.

  - **New Accounts & Unpaid Balances :** Nouveaux comptes ouverts et suivi des soldes clients en attente de virement ou de facturation.

- **Flux Flotte & Carburant :**

  - **Fuel Consumption Yesterday & Kilométrage Parcouru :** Coût total carburant de la veille, distance totale parcourue par la flotte et alerte sur les véhicules dépassant le seuil de consommation normale.

## 1.2. Graphiques & Analyses Comparatives

1.  **Courbe d'Évolution Croisée :** Pick-up vs Livraisons vs Retours sur 7 jours / 30 jours / 12 mois.

2.  **Matrice de Performance Inter-Agences :** Classement des branches (Sousse, Tunis, Sfax, Sidi Bouzid, etc.) selon le délai moyen de livraison et le taux de réussite au 1er passage.

3.  **Top 20 Clients & Alerte Churn :** Classement des 20 meilleurs e-commerçants par volume et marge nette, accompagné d'un indicateur de baisse d'activité pour prévenir le départ d'un client.

4.  **Analyse Carburant / Véhicule :** Comparaison de la consommation moyenne (Litres / 100 Km) des véhicules d'un même modèle (ex. tous les Dacia Dokker ou Peugeot Partner) pour détecter immédiatement les anomalies mécaniques ou les abus.

# MODULE 2 : Opérations, Hub Central & Agences (« Smart Dispatch & Double Débrief »)

Ce module structure le travail quotidien du **Chef Dépôt**, du **Magasinier** et du **Caissier** dans chaque branche.

## 2.1. Réception Dépôt (EDEP) & Contrôle contradictoire Taille / Poids

- **Scan d'Entrée Rapide :** À l'arrivée des camions de ramassage, les opérateurs scannent les colis à la douchette. Le statut passe automatiquement à Entrée Dépôt (EDEP).

- **Rectification de Taille Assistée (+3 DT / +6 DT) :**

  - Si un marchand a déclaré un colis en taille Petit alors qu'il s'agit manifestement d'un Moyen ou d'un Grand, l'opérateur sélectionne la taille réelle sur son écran.

  - Le système applique automatiquement la majoration contractuelle (**+3 DT pour Moyen**, **+6 DT pour Grand**) sur le tarif de livraison du client et notifie le marchand. ET imprime un mini Bordereau de réctification Prix

## 2.2. Tri Inter-Agences (Sacs / Scellés) & Génération des Runsheets (R...)

- **Manifeste de Transfert Inter-Dépôts (Linehaul) :** Pour envoyer 100 colis du Hub de Sousse vers l'Agence de Tunis, le magasinier les associe à un **Sac de Transit (L...)**. À l'arrivée à Tunis, un seul scan du code-barres du sac valide la réception des 100 colis (RDEP), signalant immédiatement tout colis manquant.

- **Affectation par Circuit & Génération du Runsheet Livreur :**

  - Chaque colis arrivé à son agence de destination est trié par Circuit (regroupement de délégations).

  - Le Chef Dépôt affecte le lot au livreur du circuit et imprime (ou pousse sur l'application) le **Runsheet Livreur.pdf (R4568765437)**, qui liste les colis, les numéros de téléphone, les montants COD et le **Total COD Attendu** de la tournée.(sur runsheet , le circuit de livraison doit etre organisée automatiquement par regroupement des adress semblable )

## 2.3. Le Double Débrief de Fin de Journée (Séparation Physique & Financière)

Pour éliminer toute confusion ou perte en fin de journée (debrief.png), la clôture d'un Runsheet s'effectue en **2 étapes verrouillées** :

| Étape du Débrief                         | Acteur Responsable | Actions & Contrôles Système                                                                                                                                                                                                                                                                                                                                  |
|------------------------------------------|--------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Étape 1 : Débrief Physique (Magasin)** | Magasinier Dépôt   | Le magasinier scanne un par un les colis non livrés rapportés par le livreur (Retourné dépôt / Retour source), les colis d'échange récupérés (E...) et les sacs de Pick-up collectés (RAM). **Verrou :** Tant que le nombre de colis physiques rendus ne correspond pas exactement au nombre de colis non livrés sur l'App Livreur, l'étape 2 reste bloquée. |
| **Étape 2 : Débrief Financier (Caisse)** | Caissier Agence    | Le caissier scanne le QR Code « Fast-Pass » du livreur. L'écran affiche : **Montant Espèces exact à encaisser** + **Liste des Chèques (Livré Chq)** à récupérer. Le caissier vérifie physiquement les billets et les chèques papier, puis valide. La caisse du livreur repasse à 0.000 DT et le montant intègre le DailyCash de l'agence.                    |

# MODULE 3 : Finance, Comptabilité COD, Facturation & Gestion des Chèques

Ce module remplace les fichiers Excel manuels (Etat_Client_Anonyme1.xlsx) par un moteur financier automatisé et infalsifiable.

## 3.1. Les 3 Modes de Facturation Automatisés

Lors de la création d'un compte dans Access Management, le mode choisi pilote automatiquement les flux financiers :

1.  **Facturation Directe (Déduction à la source sur chaque État) :**

    - Lors de chaque virement du COD au client, le système déduit automatiquement les frais de livraison des colis livrés, les suppléments de taille (+3 DT / +6 DT), les assurances premium (10 DT TTC) et les frais des colis retournés (REX).

2.  **Facturation Mensuelle (Grands Comptes / B2B) :**

    - Droppex reverse 100 % du COD encaissé au fil de l'eau et génère en fin de mois une facture consolidée des prestations logistiques.

3.  **Pack Prépayé (Carnet de Timbres / Expéditions Prépayées) :**

    - Le champ Number of Prepaid Shipping crédite le compte du client d'un solde de livraisons payées d'avance (ex. Pack de 100 livraisons). À chaque colis passé en END, le compteur décrémente de 1. Lorsque le solde atteint 10 colis restants, une alerte propose le renouvellement du pack.

## 3.2. Génération Automatique des États & Factures Légales (FACTURE Droppex.pdf)

- Dès que le département Finance valide un lot de paiement pour un client, le système génère simultanément :

  1.  **L'État Détaillé Client (Etat_Client.xlsx et PDF) :** Liste ligne par ligne chaque colis (S...), le destinataire, le statut, le montant COD brut, le coût de livraison/retour et le net.

  2.  **La Facture Fiscale Officielle (FACTURE Droppex.pdf) :** Calcule automatiquement le Total HT, la TVA applicable, le Timbre Fiscal et le Total TTC, prête pour la comptabilité et visible instantanément dans le menu Bank du client.

- **Traçabilité des Chèques (Circuit des Chèques) :** Suivi dédié des chèques encaissés par les livreurs (En caisse agence \$\rightarrow\$ En transit vers Siège/Client \$\rightarrow\$ Remis au client contre décharge).

# MODULE 4 : Gestion de Flotte, Entretien, Amendes & Carburant Corrigé

Ce module centralise la gestion du parc automobile de toutes les branches de Droppex.

## 4.1. Administration du Parc & Base Fournisseurs

- **Configuration Générale :** Mise à jour centralisée des prix officiels du carburant au litre (**Prix Litre Essence**, **Prix Litre Gasoil**, **Prix Litre Gasoil 50**).

- **Base Fournisseurs Flotte :** Répertoire complet (Nom, Type : *Mécanicien, Électricien, Pièces Auto, Assurance*, Adresse, Ville, Tél 1 & 2, Contact, RNE/Patente, Email).

- **Fiches Véhicules :** Suivi par Matricule, Branche d'affectation, Type de contrat (*Sous-traitant* ou *Livreur Interne*), Conducteur attitré, Marque, Modèle, Date de mise en circulation, État (*Actif, En entretien, Accidentée*) et coffre-fort numérique des documents (Carte grise, Assurance, Visite technique avec alertes d'expiration).

- **Suivi des Entretiens & Réparations :** Enregistrement détaillé de chaque intervention sur un véhicule actif : *Type d'intervention*, *Fournisseur pièce + Coût*, *Fournisseur main-d'œuvre + Coût*, et *Date d'intervention*.

## 4.2. Suivi Quotidien du Carburant (Formules Mathématiques Corrigées)

Le Chef Dépôt ne voit et ne gère que les véhicules actifs de sa propre branche. Pour éviter toute erreur de calcul, le système applique les formules exactes suivantes :

- **Kilométrage Parcouru :**  
  > \$\$\text{Kilométrage Parcouru} = \text{Kilométrage Aujourd'hui} - \text{Kilométrage Hier}\$\$  
  > *(Avec verrouillage strict : Kilométrage Aujourd'hui doit être strictly supérieur à Kilométrage Hier).*

- **Litres Consommés :**  
  > \$\$\text{Litres Consommés} = \frac{\text{Montant Carburant (DT)}}{\text{Prix du Litre du Carburant du Véhicule (DT)}}\$\$

- **Consommation aux 100 Km (Litres / 100 Km) :**  
  > \$\$\text{Litres / 100 Km} = \left( \frac{\text{Litres Consommés}}{\text{Kilométrage Parcouru}} \right) \times 100\$\$

- **Coût Financier aux 100 Km (Frais / 100 Km en DT) :**  
  > \$\$\text{Frais / 100 Km (DT)} = \left( \frac{\text{Montant Carburant (DT)}}{\text{Kilométrage Parcouru}} \right) \times 100\$\$

## 4.3. Gestion des Amendes Routières

- Enregistrement des contraventions (Véhicule, Conducteur, Date/Heure, Montant, Nature de l'infraction).

- Identification automatique des conducteurs récidivistes et liaison directe avec le module **RH & Paie** pour retenue sur salaire ou déduction sur le décompte du sous-traitant.

# MODULE 5 : Service Client (SAV), Gestion des Plaintes (P...) & « Circuit des Échanges »

Inspiré de vos procédures Service Client, ce module structure la résolution des litiges avec des délais de traitement (SLA) mesurés.

## 5.1. Traitement Structuré des Plaintes (P4568765437)

- **File d'Attente Intelligente par Gravité :**

  - **Urgences Opérationnelles (Traitement immédiat \< 30 min) :** Annuler la livraison, Changement adresse / numéro mobile, Pick-up non collecté. L'agent Customer Service valide la modification en 1 clic, ce qui met à jour instantanément l'application du livreur sur le terrain.

  - **Réclamations Qualité & Financières (Traitement \< 48h) :** Perte, Endommagement visible (avec photos obligatoires), Retard de livraison, Retard paiement, Échange non reçu, Comportement employé.

- **Synchronisation Transparente :** Chaque changement de statut effectué par l'agent SAV (Plainte prise en charge \$\rightarrow\$ Résolution en cours \$\rightarrow\$ Plainte résolue) notifie automatiquement l'e-commerçant sur son espace Dropship.

## 5.2. Le « Circuit des Échanges » Sécurisé de Bout en Bout

- Lorsqu'un colis Livraison + Échange (S...) est livré, le colis récupéré chez le destinataire (E...) suit un circuit tracé à 100 % :

  1.  Scan obligatoire par le livreur chez le client final.

  2.  Réception prioritaire au débrief magasinier le soir même (EDEP).

  3.  Insertion automatique dans le premier lot retour (RTRN) à destination du marchand, avec un badge distinctif **« ÉCHANGE RÉCUPÉRÉ »** jusqu'à la validation finale par code à 5 lettres (REX).

# MODULE 6 : Gestion des Accès, CRM Commercial ISO 9001, Offices & Affiliation

## 6.1. CRM Commercial Intégré & Création de Comptes (Access Management)

- **De la Prospection au Contrat :** Intégration du suivi de prospection ISO 9001. Lorsqu'un commercial valide un prospect, la fiche de création de compte (Account ou Droppex Office) recueille : *Branche, Nom Propriétaire, Raison Sociale, Nom Commercial, Gouvernorat, Délégation, Code Postal, Tél 1 & 2, Email, Adresse, Coût Livraison, Coût Retour, Patente, RNE, CIN, Type Fiscal (Personne Physique / Morale), Type Client (E-Commerce / B2B / C2C)* et génère automatiquement le contrat PDF prêt à signer.( il faut ajouter : Cout Grand , normal , petit , nature produit , date naissance expediteur CIN,type client (A,B,C )

## 6.2. Pilotage du Programme « Affilié Droppex »

- **Validation des Candidatures :** Examen et approbation des demandes d'affiliation reçues depuis le site web.

- **Moteur de Commissionnement Automatique :**

  - Attribution d'un code promotionnel unique à chaque affilié.

  - Calcul automatique de la commission : **1,5 % du Chiffre d'Affaires généré par les livraisons payées des clients parrainés sur leurs 2 premiers mois**, avec suivi des paliers de récompenses (600 DT à +1 000 DT/mois) et identification des meilleurs profils pour recrutement commercial interne.

# MODULE 7 : Ressources Humaines & Paie Connectée aux Opérations (Standard Iberis HR)

Ce module unifie les exigences de votre Cahier des Charges Fonctionnel - Iberis HR x Droppex avec les données opérationnelles de livraison :

1.  **Dossiers du Personnel & Organigramme :**

    - Fiches complètes des employés (état civil, adresse, contact d'urgence, matricule CNSS, situation fiscale, contrat, agence d'affectation) et gestion dynamique de l'organigramme hiérarchique de Droppex.

2.  **Gestion des Temps, Congés & Absences :**

    - Demandes et validations des congés payés, congés maladie et absences.

    - **Interconnexion Opérations :** Un livreur déclaré en congé ou absent dans le module RH apparaît automatiquement comme « Indisponible » sur l'écran d'affectation des Runsheets du Chef Dépôt.

3.  **Moteur de Paie et Décompte Sous-Traitants Automatisé :**

    - Calcul automatique de la rémunération mensuelle selon le type de contrat du livreur (**Contractuel**, **Sous-Traitant**, **Extra**) :

      - Remontée automatique du **nombre exact de colis livrés et encaissés** sur la période depuis le module Opérations.

      - **Option « Forcer des frais/primes de livraison supplémentaires » :** Permet d'ajouter une prime exceptionnelle sur certaines tournées ou zones éloignées, avec champ de justification obligatoire et validation Direction.

      - Retenue automatique des amendes routières (Gestion des amendes), avances sur salaire, cotisations CNSS et impôts (IRPP).

    - Édition et distribution numérique des fiches de paie et des états de règlement sous-traitants.

4.  **Performance, Relations Employés & Reporting RH :**

    - Évaluations périodiques basées sur des indicateurs objectifs (taux de livraison, ponctualité, entretien du véhicule, absence de plaintes clients), enquêtes de satisfaction interne et tableaux de bord RH (turnover, absentéisme, masse salariale par agence).
