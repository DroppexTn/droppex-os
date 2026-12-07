## Droppex OS (V5.0) — Tour d'Intervention Temps Réel & Operations Control

Ce document constitue le cahier des charges granulaire du **Module 5 (Service Client /**

**SAV,**

**Gestion des Plaintes,**

**Circuit des Échanges,**

**Annulations et Modifications)** de **Droppex OS (V5.0)**. Il transforme le Service Client d'un simple centre d'enregistrement d'appels en une **Tour d'Intervention Temps Réel** directement connectée à l'Application Livreur, aux Chefs Dépôt (Module 2), à la Finance (Module 3) et aux Ressources Humaines (Module 7).

# 1. Acteurs du Module & Matrice des Permissions SAV

Cinq profils interagissent avec le moteur SAV et les flux de modification/échange :

- **Responsable Service Client (Superviseur SAV - Siège) :** Pilote les délais de résolution (SLA ISO 9001), réaffecte les tickets critiques, valide les demandes d'indemnisation financière (Perte / Endommagement) avant envoi à la Finance, et audite la qualité des agents.

- **Agent Customer Service (Téléopérateur SAV) :** Traite la file d'attente des plaintes (P...), exécute les modifications à chaud (changement d'adresse, téléphone, montant COD, annulation), relance les destinataires injoignables (TNT1 / TNT2) et met à jour les statuts des tickets.

- **Chef Dépôt / Magasinier (Branche Locale) :** Reçoit les ordres de recherche physique au dépôt (en cas de suspicion de perte ou d'échange bloqué), photographie les colis endommagés au quai et valide le passage en PRTR (Préparation Retour) des colis annulés.

- **Livreur (App. Livreur) :** Reçoit les notifications push prioritaires en cas de modification en cours de tournée (nouveau numéro, nouvelle adresse, baisse du montant COD ou ordre d'annulation immédiate) et exécute le scan obligatoire des colis d'échange (E...).

- **Marchand Expéditeur (Dropship Lite / Pro & Office) :** Ouvre les plaintes (P...), suit leur avancement en temps réel et intervient via le module *Live Rescue*.

| Sous-Module / Action Système                           | Superviseur SAV         | Agent SAV                    | Chef Dépôt                | Marchand (Pro/Lite)         |
|--------------------------------------------------------|-------------------------|------------------------------|---------------------------|-----------------------------|
| **5.1. Console Ticketing & File d'Attente SLA (P...)** | Complet & Réaffectation | Prise en charge & Traitement | Vue tickets de sa branche | Vue de ses propres plaintes |
| **5.2. Modifications à Chaud (Adresse, Tél, COD)**     | Complet                 | Exécution & Push Livreur     | Lecture & Application     | Demande / Live Rescue       |
| **5.3. Protocole d'Annulation de Livraison (ANNL)**    | Complet                 | Validation & Blocage         | Mise en bac Retour PRTR   | Demande d'annulation        |
| **5.4. Circuit Complet des Échanges (S... + E...)**    | Audit & Déblocage       | Suivi & Réclamation          | Scan Quai & Lot Retour    | Création & Réception REX    |
| **5.5. Enquête Perte / Avarie & Indemnisation**        | Validation & Envoi DAF  | Constitution du dossier      | Recherche & Photo preuve  | Dépôt preuves / Facture     |
| **5.6. Plaintes Comportement & Liaison RH**            | Transmission DRH        | Qualification ticket         | Rapport contradictoire    | Signalement initial         |

# 2. Sous-Module 5.1 : Console Centrale des Plaintes (P4568765437) & Moteur SLA ISO 9001

Chaque réclamation créée par un marchand (depuis son menu 6 - Plainte et suivi) ou saisie par un agent suite à un appel génère un ticket unique **P + 10 chiffres (ex. P4568765437)** obligatoirement lié à un numéro de suivi colis (S...) ou à un manifeste (L...).

## 2.1. Les 3 États Officiels du Ticket & Leurs Sous-Statuts Internes

Conformément au standard Droppex, le marchand voit l'évolution de sa plainte à travers **3 états clairs**, pilotés en interne par les actions de l'agent Customer Service :

1.  **Plainte prise en charge (PRISE_EN_CHARGE) :** Dès qu'un agent SAV ouvre le ticket ou que le routeur automatique l'assigne à un opérateur. Le marchand est notifié que son dossier est entre les mains d'un agent nommé.

2.  **Résolution en cours (RESOLUTION_EN_COURS) :** L'agent a lancé une action concrète (appel au livreur, demande de vérification physique au Chef Dépôt, appel au destinataire, ou ouverture d'enquête financière).

3.  **Plainte résolue (RESOLU) :** L'action corrective a abouti (colis livré, adresse modifiée, échange retrouvé, virement exécuté ou avoir d'indemnisation validé) avec un **commentaire de clôture obligatoire** visible par le marchand.

## 2.2. Matrice des 9 Types de Plaintes, Priorités & Délais de Traitement (SLA)

| Type de Plainte (Liste Officielle)     | Niveau de Priorité   | SLA Prise en Charge | SLA Résolution Cible | Routage Automatique & Action Système                                                                       |
|----------------------------------------|----------------------|---------------------|----------------------|------------------------------------------------------------------------------------------------------------|
| **1. Annulez la livraison**            | 🔴 Critique (Live)   | **\< 5 min**        | **\< 15 min**        | Bloque immédiatement le colis sur l'App Livreur + Alerte sonore Agent SAV & Dépôt.                         |
| **2. Changement adresse / num mobile** | 🔴 Critique (Live)   | **\< 10 min**       | **\< 30 min**        | Mise à jour fiche colis + Push instantané sur l'écran du livreur en tournée.                               |
| **3. Pick up non collecté**            | 🔴 Haute (Terrain)   | **\< 15 min**       | **\< 2 heures**      | Alerte directe au Chef Dépôt & Agent Dispatch de la branche de l'expéditeur.                               |
| **4. Retard de livraison**             | 🟠 Moyenne           | **\< 1 heure**      | **\< 24 heures**     | Relance prioritaire au Chef Dépôt de destination + Marquage colis « Prioritaire 🔥 » au prochain Runsheet. |
| **5. Échange non reçu**                | 🟠 Haute (Stock)     | **\< 2 heures**     | **\< 24 heures**     | Vérification croisée du code-barres retour E... et du dernier scan débrief magasinier.                     |
| **6. Retard paiement**                 | 🟠 Haute (Finance)   | **\< 2 heures**     | **\< 24 heures**     | Routage vers la file partagée SAV / Comptabilité Siège (Module 3) pour vérification du statut ENCS / RIB.  |
| **7. Endommagement visible**           | 🔴 Critique (Litige) | **\< 1 heure**      | **\< 48 heures**     | Exige l'upload de 2 photos minimum + Gel de l'état du colis + Ouverture dossier contradictoire.            |
| **8. Perte**                           | 🔴 Critique (Litige) | **\< 2 heures**     | **\< 72 heures**     | Lance une « Enquête de Recherche Inter-Dépôts » sur le dernier point de scan connu.                        |
| **9. Comportement employé**            | 🔴 Confidentiel (RH) | **\< 2 heures**     | **\< 48 heures**     | Routage vers Superviseur SAV + Notification au Chef Dépôt et Module RH (Module 7).                         |

## 2.3. Description de l'Écran « Cockpit Agent Customer Service »

L'écran de travail de l'agent SAV est divisé en **3 panneaux ergonomiques** pour éviter de changer de page :

- **Panneau Gauche (File d'attente intelligente des tickets P...) :** Triée automatiquement par urgence SLA (les tickets Annulez la livraison et Changement adresse sur des colis actuellement ENCR en cours de livraison clignotent en haut de liste avec un compte à rebours).

- **Panneau Central (Traitement du Ticket & Fil de Discussion) :**

  - Affiche la demande du marchand, le Votre Numéro mobile de contact, la Description plainte et les pièces jointes.

  - **Boutons d'Action Rapide (1-Clic) :** \[Modifier Adresse/Tél\], \[Modifier COD\], \[Bloquer/Annuler Livraison\], \[Appeler Livreur\], \[Appeler Destinataire\], \[Demander Recherche au Chef Dépôt\].

  - Zone de saisie du **Message de réponse au Marchand** et sélecteur d'état (Plainte prise en charge, Résolution en cours, Plainte résolue).

- **Panneau Droit (Radiographie Complète du Colis S... en Temps Réel) :**

  - Affiche toute la vie du colis : heure de création, manifeste L..., scans dépôts, Runsheet actuel R..., nom et téléphone direct du livreur qui porte le colis, position GPS actuelle du livreur, et historique des appels tentés par le livreur.

# 3. Sous-Module 5.2 : Protocole des « Modifications à Chaud » (Adresse, Téléphone, Montant COD, Créneau)

Lorsqu'un marchand soumet une plainte Changement adresse num mobile ou utilise le module Live Rescue (ou appelle le SAV), le système gère 3 scénarios selon la position physique du colis au moment de la demande :

## 3.1. Scénario A : Le colis est encore chez le marchand (EXCR / END) ou au Dépôt même gouvernorat (EDEP / RDEP)

1.  L'agent SAV (ou le marchand directement si le colis est en EXCR) modifie le Numéro Mobile 1/2, la Délégation, la Note adresse ou le Montant COD.

2.  **Action Système :** La modification est appliquée instantanément en base de données. Lors du prochain scan du colis par le magasinier ou lors de la génération du Runsheet Livreur.pdf, ce sont les **nouvelles coordonnées** qui s'impriment automatiquement sur la feuille de route.

## 3.2. Scénario B : Le colis est actuellement dans le camion du livreur (ENCR — En Cours de Livraison)

C'est le cas le plus fréquent et le plus critique :

1.  L'agent SAV valide la modification (ex. *Nouveau téléphone : 55 999 888* ou *Nouvelle précision d'adresse : Immeuble Y, 3e étage* ou *Nouveau montant COD après remise commerciale*).

2.  **Synchronisation Temps Réel vers App. Livreur :**

    - Le serveur envoie une notification Push prioritaire avec alerte sonore sur le téléphone du livreur.

    - Sur la fiche du colis dans l'App. Livreur, un bandeau jaune vif apparaît : **🔄 MODIFICATION SAV / MARCHAND À \[Heure\] : Vérifiez les nouvelles informations avant de livrer !**.

    - Si le montant COD a été modifié (ex. réduit de 90,000 DT à 75,000 DT), l'ancien montant est barré et le bouton Colis livré ainsi que le débrief caisse du soir (debrief.png) prennent automatiquement en compte **75,000 DT** sans aucune erreur comptable possible.

## 3.3. Scénario C : Le changement d'adresse implique un changement de Gouvernorat ou d'Agence (Reroutage)

- Si le colis S4568765437 a été envoyé à l'**Agence de Sfax** par erreur et que la nouvelle adresse demandée se trouve à **Tunis** :

  1.  L'agent SAV modifie le Gouvernorat et la Délégation sur la fiche du colis.

  2.  Le système génère automatiquement un ordre de **« Reroutage Inter-Dépôts »**.

  3.  Lorsque le magasinier de Sfax scanne le colis au débrief du soir, l'écran lui ordonne de reimprimer le bordereau et faire **Reroutage** , placer le colis dans le sac de transit (L-SAC-...) à destination de Tunis.

# 4. Sous-Module 5.3 : Protocole Strict d'Annulation de Livraison (Annulez la livraison)

Lorsqu'un marchand demande d'annuler une expédition (ex. le client final s'est désisté, erreur de commande, ou doublon d'envoi), le système agit comme un coupe-circuit immédiat pour empêcher que le colis ne soit livré par erreur :

## 4.1. Règles de Gestion de l'Annulation selon l'Étape du Colis (RG-SAV-ANNL)

- **Cas 1 — Annulation avant le ramassage (EXCR ou END) :**

  - Le colis passe immédiatement à l'état **ANNL (Annulé)**.

  - S'il faisait partie d'un manifeste d'enlèvement L..., il en est retiré automatiquement. Aucuns frais ne sont facturés au marchand (et si le marchand est en Pack Prépayé, son crédit de \$+1\$ livraison lui est immédiatement recrédité).

- **Cas 2 — Annulation alors que le colis est déjà dans le réseau Droppex (RAM, EDEP, TRNS, RDEP) :**

  - Le colis passe automatiquement à l'état **PRTR (Préparation Retour Expéditeur)** avec le motif Annulé à la demande de l'expéditeur.

  - **Verrou Quai & Dispatch :** Si un magasinier ou un agent de dispatch tente d'affecter ce colis sur un Runsheet de livraison, le poste de scan émet une **Sirène d'Erreur Rouge** : *« ⛔ LIVRAISON ANNULÉE PAR L'EXPÉDITEUR — PLACER IMMÉDIATEMENT DANS LE BAC RETOUR EXPÉDITEUR ! »*.

- **Cas 3 — Annulation d'urgence pendant que le livreur est sur la route (ENCR) :**

  - Dès que le marchand soumet la plainte Annulez la livraison (ou que l'agent SAV clique sur \[Bloquer & Annuler la Livraison\]) :

    1.  Le téléphone du livreur reçoit une alerte plein écran : **🛑 STOP LIVRAISON : Le colis \#S4568765437 vient d'être ANNULÉ par l'expéditeur. Ne pas remettre au client !**.

    2.  **Verrouillage des boutons sur App. Livreur :** Les boutons verts Colis livré et bleus Colis livré Chq sont **désactivés et grisés** sur le téléphone du livreur. Seul le bouton Retourné dépôt (Motif : Annulé par l'expéditeur) reste actif.

    3.  Le soir au Débrief Étape 1 (Magasin), le magasinier scanne le colis qui bascule directement dans le lot de retour vers l'expéditeur (PRTR \$\rightarrow\$ RTRN).

# 5. Sous-Module 5.4 : Le « Circuit des Échanges » de Bout en Bout (Livraison + Échange)

Le service **Livraison + Échange** est l'un des services à plus forte valeur ajoutée de Droppex, mais aussi le plus sensible aux litiges (Échange non reçu) si l'aller et le retour ne sont pas mathématiquement liés. Voici le protocole infaillible mis en place dans Droppex OS V5.0 :

## 5.1. Les 6 Étapes Verrouillées du Cycle d'Échange (Aller S... \$\leftrightarrow\$ Retour E...)

- **1. Création Marchand :** Génère Colis Aller (S4568765437) + Étiquette Échange Liée (E4568765437).

- **2. Tri & Dispatch Hub :** Le Runsheet Livreur affiche l'alerte « 🔄 ÉCHANGE OBLIGATOIRE ».

- **3. Livraison Client Final :** App Livreur BLOQUE le bouton "Livré" tant que E4568765437 n'est pas photographié. (photo du colis avec le borderaux coller )

> **4. Débrief Soir (Étape 1) :** Le Magasinier DOIT scanner l'entrée physique de E4568765437 pour libérer le livreur.

- **5. Lot Retour (Flux Entrant) :** E4568765437 est inséré en priorité dans le Lot Retour (RTRN) avec badge "ÉCHANGE".

- **6. Remise Expéditeur (REX) :** Le Marchand vérifie son article échangé et donne le Code à 5 Lettres au livreur.

## 5.2. Détail Opérationnel & Gestion des Exceptions d'Échange

1.  **Double Étiquetage dès le Départ :**

    - Lorsque l'expéditeur crée un colis en sélectionnant le service Livraison + Échange, le PDF du bordereau imprime le bordereau principal **S4568765437 (Colis Aller)** ainsi qu'un **Talon Détachable Autocollant E4568765437 (Étiquette Retour Échange)** placé dans une pochette transparente sur le colis (ou pré-imprimé au dépôt).

    - Le bordereau mentionne obligatoirement la **Description de l'article à récupérer** (ex. *Chaussures pointure 41 en boîte d'origine*).

2.  **Contrôle sur le Terrain par le Livreur :**

    - Devant le client final, le livreur remet le nouveau colis S4568765437, encaisse l'éventuelle différence de prix (COD) si il y on a , et récupère l'ancien article du client.

    - Il colle le talon autocollant E4568765437 sur l'article récupéré, le scanne avec son application et prend une photo rapide de l'article.

    - **Que se passe-t-il si le client final veut prendre le nouveau colis mais refuse de rendre l'ancien article ?** Le livreur ne peut pas forcer la validation : il doit sélectionner Retourné dépôt (Motif : Client n'a pas l'article d'échange) ou demander au marchand via *Live Rescue* s'il autorise une transformation exceptionnelle en livraison simple.

3.  **Traitement de la Plainte « Échange non reçu » :**

    - Si un marchand ouvre un ticket P... avec le motif Échange non reçu, l'écran de l'agent SAV affiche côte à côte :

      - La fiche du colis aller S4568765437 (livré le jour \$J\$).

      - La fiche du colis retour lié E4568765437, avec la photo prise par le livreur chez le client, le nom du magasinier qui l'a bippé au débrief du soir, et le numéro du lot retour L... dans lequel il se trouve actuellement. L'agent peut répondre au marchand en moins de 30 secondes avec la localisation exacte de son échange.

# 6. Sous-Module 5.5 : Gestion des Litiges Lourds (Perte & Endommagement Visible) & Workflow d'Indemnisation

Lorsqu'un colis est signalé comme perdu ou cassé, le module SAV orchestre une procédure d'enquête contradictoire avant toute indemnisation financière.

## 6.1. Protocole d'Enquête « Perte de Colis » (PERTE)

1.  **Déclenchement :** Ouverture d'une plainte Perte par le marchand ou détection automatique d'un colis bloqué sans scan depuis plus de **72 heures** (Alerte Manquant).

2.  **Identification Automatique du « Dernier Responsable de Garde » :**

    - Le système analyse le journal d'événements (parcel_events) et identifie la dernière personne ayant bippé le colis :

      - *Si dernier scan = RAM par Livreur X (non scanné en EDEP)* \$\rightarrow\$ Responsabilité présumée : **Livreur de Ramassage X**.

      - *Si dernier scan = EDEP au Dépôt A (non scanné dans un sac TRNS)* \$\rightarrow\$ Responsabilité présumée : **Magasin Dépôt A**.

      - *Si dernier scan = ENCR sur Runsheet R... (non rendu au débrief)* \$\rightarrow\$ Responsabilité présumée : **Livreur de Tournée Y**.

3.  **Ordre de Recherche Physique (Délai 24h) :**

    - L'agent SAV envoie en 1 clic un **Ordre de Recherche Prioritaire** au Chef Dépôt concerné. Le Chef Dépôt dispose de 24 heures pour retrouver et scanner le colis ou confirmer la perte définitive.

4.  **Clôture & Passage en Indemnisation :**

    - Si le colis n'est pas retrouvé sous 48h/72h, le Superviseur SAV passe le colis à l'état **PERDU**, clôture la plainte P... avec motif Indemnisation validée et transmet la fiche au **Module 3 (Finance)** pour création automatique de l'avoir client (Remboursement à 100 % si Assurance Premium 10 DT souscrite, ou barème contractuel standard) et imputation sur le responsable identifié.

## 6.2. Protocole « Endommagement Visible » (ENDOMMAGEMENT_VISIBLE)

1.  **Preuves Photographiques Obligatoires :** Lors de la création d'une plainte pour avarie, le système exige le téléversement d'au moins **2 photos** (vue extérieure du carton avec le bordereau S... lisible + vue de l'article endommagé à l'intérieur) ainsi que la **vérification de la case Fragile**.

2.  **Comparaison avec les Photos Dépôt :** Le Superviseur SAV compare les photos du client avec la photo de contrôle prise au quai (EDEP) ou lors du débrief magasinier (Sous-Module 2.6).

3.  **Décision :** Approbation d'indemnisation totale, partielle ou rejet motivé (ex. *Emballage initial insuffisant pour un produit liquide non déclaré comme fragile*).

# 7. Sous-Module 5.6 : Plaintes « Comportement Employé », Notifications Automatiques & KPIs SAV

## 7.1. Traitement Confidentiel des Plaintes Comportement employé

- Lorsqu'un marchand ou un destinataire signale un comportement inapproprié d'un livreur ou d'un agent (Comportement employé) :

  - Le système identifie automatiquement le livreur affecté au colis S... concerné.

  - Le ticket est classé en confidentialité restreinte : il est transmitted au **Superviseur SAV**, au **Chef Dépôt** du livreur et s'inscrit automatiquement dans l'onglet **« Relations Employés / Griefs & Discipline » du Module 7 (Ressources Humaines)** pour audition du salarié et impact sur sa prime qualité mensuelle.

## 7.2. Moteur de Notifications Proactives (Réduction des Appels Entrants de 60 %)

Pour éviter que les marchands n'appellent le Service Client pour des demandes répétitives, le système envoie des notifications automatiques en temps réel sur le portail Dropship, l'application mobile et par email/SMS :

1.  **Notification de Livraison Réussie** **:** Dès qu'un colis appartenant au marchand passe à l'état LIVR (avec précision du mode : *Payé Espèces* ou *Payé Chèque*).

2.  **Notification de Départ de Lot Retour :** Dès que des colis retours sont mis en transit (RTRN) vers le marchand, accompagnée du **Code de réception à 5 lettres**.

3.  **Notification d'Évolution de Plainte (P...) :** À chaque passage du ticket en Plainte prise en charge, Résolution en cours ou Plainte résolue.

## 7.3. Tableau de Bord Qualité du Service Client (KPIs ISO 9001)

Le Superviseur SAV et le Super Admin suivent quotidiennement :

- **Temps Moyen de Première Prise en Charge (FRT)** et **Temps Moyen de Résolution (MTTR)** par catégorie de plainte.

- **Taux de Sauvetage des Colis en Souffrance (% de colis TNT1 finalement livrés grâce à l'intervention SAV / Live Rescue)**.

- **Classement des Agents SAV** (Nombre de tickets traités par jour, respect des SLA, note de satisfaction marchand après clôture du ticket).

- **Top 5 des Causes de Plaintes par Agence** (permettant d'identifier immédiatement si une agence régionale cumule des retards de Pick-up ou des avaries anormales).
