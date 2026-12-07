**Positionnement :** Le Co-Pilote de Terrain Anti-Fraude, 100 % Hors-Ligne (Offline-First) et Connecté en Temps Réel à l'Écosystème Dropship Pro Sender.

L'analyse du MVP actuel (App. Livreur V4.0) et de la réalité du terrain en Tunisie révèle que l'application ne doit pas être une simple « télécommande à boutons de statuts ». Sur la route, un livreur (qu'il soit **Contractuel**, **Sous-Traitant** ou **Extra**) fait face à **5 réalités quotidiennes critiques** que cette version V5.0 résout à la racine :

- **La tentation du « Faux Tentative / Faux Injoignable » :** En fin d'après-midi, un livreur fatigué peut être tenté de cliquer sur Retourné dépôt depuis un café sans avoir appelé le client ni s'être déplacé.

- **La barrière des adresses floues (« Près du kiosque... ») :** Le champ libre Note adresse ne suffit pas. Le livreur perd 30 % de son temps au téléphone pour demander une localisation WhatsApp.

- **Les coupures de réseau 4G et la batterie :** Dans certaines délégations (ex. zones rurales de Sidi Bouzid, Kairouan, Kasserine) ou à l'intérieur des immeubles/dépôts, la 4G coupe. Si l'application mouline au moment de scanner un colis ou d'encaisser, le livreur abandonne l'outil.

- **Le chaos du débrief de 17h00 au dépôt :** Faire la queue pendant 45 minutes devant le magasinier puis devant le caissier (debrief.png) avec une liasse de billets, des chèques froissés (Livré Chq) et des colis d'échange mélangés.

- **Le suivi du véhicule et du carburant :** Actuellement saisi manuellement par le Chef Dépôt avec des risques d'erreurs de frappe sur le kilométrage (Gestion de Flotte).

MODULE 1 : Prise de Service, Check-up Véhicule & Chargement (« Morning Start »)

Avant même que le livreur ne puisse voir ou modifier sa feuille de route (Runsheet), l'application structure son départ du dépôt en **3 étapes rapides (moins de 90 secondes)** :

# 1.1. Pointage & Check-in Véhicule (Connecté à la Gestion de Flotte & RH)

- **Identification du Véhicule :** À l'ouverture de l'application le matin, le système affiche le véhicule affecté au livreur (ex. 205 TU 1494 / Dacia Dokker). Si le livreur a changé de camionnette, il scanne le QR Code collé sur le pare-brise du véhicule qu'il prend.

- **Saisie & Photo Obligatoire du Compteur Kilométrique :**

  - Pour alimenter automatiquement le tableau Carburant du Chef Dépôt, le livreur saisit le kilométrage affiché au tableau de bord et prend une photo rapide du compteur.

  - **Sécurité Mathématique :** L'application bloque la saisie si le kilométrage du matin est inférieur au dernier kilométrage enregistré la veille (Km Hier).

- **Signalement Express d'Incident Véhicule :** Un bouton *« Signaler un problème mécanique / pneu / voyant »* permet d'envoyer une alerte directe au gestionnaire du parc (Entretien et réparation).

# 1.2. Chargement par Scan du Runsheet (« Scan-to-Van »)

- **Validation du Runsheet :** Le livreur scanne le QR Code Maître imprimé en haut de sa feuille de route papier (Runsheet Livreur.pdf) ou valide sa liste numérique.

- **Contrôle des Multi-Cartons (1/3, 2/3, 3/3) :** Si sa tournée contient une expédition multi-cartons, l'application affiche une alerte sonore et visuelle : *« Attention : Le colis S4568765437 comporte 3 cartons (1/3, 2/3, 3/3). Scannez les 3 étiquettes avant de charger. »*

- **Téléchargement Hors-Ligne Automatique :** Dès que le chargement est validé, toutes les fiches colis de la tournée (Runsheet) et les ramassages prévus (Pickup) sont téléchargés dans la mémoire interne du téléphone.

MODULE 2 : Navigation Unifiée & Orchestration Dynamique (« Runsheet + Pick-up »)

Conformément à la vision MVP poussée à un niveau supérieur, l'onglet principal fusionne la liste et la carte interactive.

# 2.1. Carte Interactive Intelligente à 3 Types de Pins

La carte affiche le parcours optimisé du livreur avec des marqueurs distincts et numérotés par ordre logique de passage :

- **Pin Bleu (Livraison Client - Runsheet) :** Affiche le montant COD(le montant n est pas une necessité ) sur le marqueur. Un badge spécial indique s'il s'agit d'un **Échange** ou d'un **Colis Fragile / Multi-carton**.

- **Pin Orange (Ramassage E-Commerçant - Pick-up) :** Affiche le nom de la boutique et le nombre de colis à collecter (ex. 14 colis).

- **Pin Violet (Remise de Lot Retour - RTRN vers REX) :** Indique qu'un lot de retours doit être déposé chez ce commerçant contre son code à 5 lettres.

# 2.2. Injection Dynamique de Pick-up & Partage de Localisation WhatsApp

- **Notification Pick-up Temps Réel :** Lorsqu'un commerçant de la zone du livreur génère un manifeste Enlèvement demandé (END) en cours de journée, le livreur reçoit une notification Push avec vibration : *« Nouveau Pick-up à 1,2 km : Boutique X (8 colis) »*.

- **Bouton « Demander Localisation GPS au Client (1-Clic) » :**

  - Sur chaque fiche colis, si l'adresse écrite dans Note adresse est vague, le livreur appuie sur l'icône **WhatsApp Pin**.

  - Le système envoie automatiquement un message WhatsApp/SMS au destinataire : *« Bonjour \[Nom\], votre livreur Droppex arrive avec votre colis. Cliquez sur ce lien pour lui partager votre position GPS exacte en 1 clic. »* Dès que le client clique, le Pin Bleu se déplace exactement devant la maison du client sur la carte du livreur.

MODULE 3 : Exécution de la Livraison & Protocoles Anti-Fraude (« Smart Action Screen »)

En ouvrant le détail d'un colis (écran Détail colis contenant Téléphone 1 & 2, Nom, Ville, Adresse, Service, Remarque et Montant COD en grand format), les **5 boutons d'action** sont régis par des règles métier strictes :

# 3.1. Les 5 Actions et leurs Verrous de Sécurité

| Bouton sur l'App Livreur                             | Code État     | Règles Métier & Verrous de Sécurité Obligatoires (V5.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
|------------------------------------------------------|---------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **1. Colis livré (Espèces)**                         | LIVR          | Ajoute instantanément le montant exact en TND dans la Caisse du livreur. **Verrou « Livraison + Échange » :** Si le service est Livraison + Échange, le bouton affiche d'abord : *« Article à récupérer : \[Description\]. Scannez le code-barres retour E... et prenez une photo de l'article récupéré »*. Sans ce scan, impossible de valider la livraison.                                                                                                                                                                                                                         |
| **2. Colis livré Chq**                               | LIVR (Chèque) | Ouvre automatiquement l'appareil photo avec un cadre de visée pour **photographier le chèque recto** (vérification de la lisibilité). Demande la saisie rapide des **7 derniers chiffres du chèque** et le choix de la **Banque**. Ajoute le montant dans la ligne distincte Livré Chq de sa caisse.                                                                                                                                                                                                                                                                                  |
| **3. Retourné expéditeur** *(Validation Lot Retour)* | REX           | Utilisé lorsque le livreur rend un lot retour ou un colis retour à l'expéditeur. Ouvre un pavé de saisie à **5 cases** : le livreur doit obligatoirement taper le **Code à 5 lettres** généré par le système du client (Flux Entrant) pour prouver que le commerçant a bien reçu sa marchandise.                                                                                                                                                                                                                                                                                      |
| **4. Retourné dépôt** *(Tentative échouée / Report)* | TNT1 / TNT2   | **VERROU ANTI-FRAUDE N°1 (Preuve d'appel) :** Le bouton est grisé tant que le livreur n'a pas cliqué sur le numéro de téléphone depuis l'application pour appeler le client (ou enregistré au moins 2 tentatives d'appel).**VERROU ANTI-FRAUDE N°2 (Geofencing) :** Si le livreur est à plus de 1 km de la délégation sans justification, l'application enregistre une alerte GPS pour le Chef Dépôt.**Choix du Motif Obligatoire :** *Client injoignable / Téléphone éteint*, *Reporté par le client (Sélectionner la date sur calendrier)*, *Adresse introuvable*, *Client absent*. |
| **5. Retour source** *(Refus définitif)*             | PRTR          | Utilisé si le client refuse catégoriquement le colis (ex. *Annulé*, *Produit non conforme*, *Refus de payer*). Exige la sélection du motif exact de refus et déclenche une alerte immédiate chez le commerçant.                                                                                                                                                                                                                                                                                                                                                                       |

# 3.2. Connexion en Direct avec le « Live Rescue » (Dropship Pro Sender)

Lorsqu'un livreur clique sur **Retourné dépôt (Injoignable / Problème prix)** ou **Retour source**, le colis ne passe pas immédiatement en échec définitif :

- Un bandeau *« En attente d'assistance Marchand (Live Rescue) »* s'affiche.

- Si l'équipe SAV du marchand (Dropship Pro Sender) intervient dans les minutes qui suivent (ex. en fournissant un 2e numéro ou en baissant le montant COD de 80 DT à 70 DT pour sauver la vente), le téléphone du livreur sonne avec une alerte prioritaire : **« Mise à jour Marchand sur le colis S4568765437 : Nouveau montant COD à encaisser = 70.000 DT (au lieu de 80.000 DT) / Nouveau Tél : 98... »**.

MODULE 4 : Expérience « Pick-up » & Scan par Lot (Manifeste L...)

Dans le MVP actuel, l'écran Pickup est vide ou demande de scanner les colis un par un. Le nouveau modèle structure le fonctionnement de la manière suivante :

# 4.1. Deux Modes de Collecte chez le Commerçant

- **Mode Express « Scan Manifeste (L4568765437) » (Pour les clients de confiance / grands volumes) :** Le livreur clique sur le bouton flottant de scan orange et flashe uniquement le code-barres du Manifeste papier L4568765437 imprimé par le client. L'application affiche : *« Manifeste L4568765437 détecté : 45 colis. Confirmez-vous avoir compté 45 colis ? »*. Le livreur valide et signe (ou fait signer le client sur l'écran).

- **Mode Unitaire « Scan Colis par Colis » (Avec compteur sonore) :** Le livreur laisse la caméra ouverte en mode rafale (« Continuous Scan »). À chaque carton bippé, le téléphone émet un *« Bip »* vert et incrémente le compteur (1/15, 2/15... 15/15). Si un colis n'était pas déclaré dans la demande de Pick-up (Active Parcel), le téléphone vibre avec une alerte rouge.

# 4.2. Preuve de Passage (« Marchand Fermé / Pick-up Non Prêt »)

Pour éviter la plainte client Pick up non collecté, si le livreur se présente chez l'e-commerçant mais que la boutique est fermée ou les colis non emballés, il clique sur **« Pick-up Impossible »** et prend une photo de la devanture fermée (horodatée + coordonnées GPS). Le client ne pourra plus contester le passage auprès du Service Client.

MODULE 5 : Portefeuille (« Caisse »), Plafond de Cash & Pré-Débrief Express

L'écran Caisse / Statistique affiche le statut du plafond de cash, le décompte des statuts (Livré, Livré Chq, Retourné expéditeur, Retourné dépot, Retour source) et la jauge circulaire de complétion :

# 5.1. Gestion Dynamique du Plafond d'Espèces (« Cash Limit Alert »)

- Chaque livreur possède un plafond de sécurité d'espèces en poche (ex. paramétrable à 2 500 DT pour un nouveau livreur Extra et 6 000 DT pour un Contractuel ancien). (sans limite pour les deux )

- **Calculateur Temps Réel :**

  - **Solde Espèces en Poche (Cash Balance) :** Somme exacte des colis Livré (Espèces).

  - **Solde Chèques en Portefeuille (Chèques) :** Somme et nombre de chèques physiques détenus.

- Si le plafond d'espèces est atteint en milieu de journée, une bannière orange invite le livreur à effectuer un **Versement Intermédiaire** (dépôt agence ou versement bancaire/postal avec photo du reçu) pour débloquer sa jauge. (c est pas necessaire )

# 5.2. Saisie Carburant en Route (Synchronisée avec Gestion de Flotte)

Un bouton rapide **« Ajouter Plein Carburant »** dans l'onglet Caisse permet au livreur qui effectue un plein de 30 DT ou 50 DT de gasoil de photographier le ticket de la station-service et le compteur kilométrique. La ligne s'insère automatiquement dans le tableau Carburant du Chef Dépôt avec le calcul des Litres / 100 Km et Frais / 100 Km.

# 5.3. Le « Fast-Pass Debrief » (Débrief en 30 secondes à 17h00)

Sur le chemin du retour vers le dépôt, l'application génère un **Écran Récapitulatif de Clôture** muni d'un **QR Code de Débrief Unique** :

1.  **Nombre de colis non livrés à rendre au Magasinier** (ex. 4 colis Retourné dépôt + 2 Échanges récupérés).

2.  **Montant exact Espèces à remettre au Caissier** (ex. 1 420,500 DT) + **Nombre de Chèques** (ex. 2 chèques = 350,000 DT).

Arrivé au dépôt, le caissier scanne le QR Code sur l'écran du téléphone du livreur, compte les billets, clique sur Valider sur son écran (debrief.png), et l'application du livreur affiche : **« Tournée Clôturée — Caisse remise à 0.000 DT »** avec un reçu numérique dans son historique.

MODULE 6 : Onglet « Performance », Gamification & Transparence Paie (RH)

Les livreurs (notamment les **Sous-Traitants** à l'acte et les **Contractuels** avec primes) disposent d'un suivi transparent de leur rémunération :

# 6.1. Compteur de Gains & Commissions Temps Réel (Connecté au module Gestion RH - Paie)

- Affiche le suivi d'activité : *Colis livrés aujourd'hui* vers *Colis livrés ce mois* vers **Commission / Prime cumulée ce mois (en DT)**.

- Si le responsable d'exploitation accorde un bonus de tournée difficile, le livreur reçoit une notification instantanée : *« +15 DT de prime exceptionnelle ajoutée sur votre tournée d'aujourd'hui »*.

# 6.2. Indicateurs de Qualité ISO 9001

- **Taux de Livraison (Jauge Verte vs Grise Livré / Retour) :** Objectif contractuel affiché (ex. \> 82 %).

- **Respect des Délais Pick-up** et **Note de satisfaction client** (basée sur l'absence d'incidents signalés sous Comportement employé).

# 6.3. Historique des Amendes & Retenues

Transparence opérationnelle : si une infraction routière est enregistrée dans le module Gestion des amendes, le livreur en est directement notifié sur son application avec la date et le cliché du PV avant régularisation sur la paie.

MODULE 7 : Exigences Techniques Terrain (« Zero-Crash & Offline-First »)

# 7.1. Mode 100 % Hors-Ligne (Offline-First) + Lecture QR Code Bordereau

- Le nouveau bordereau Droppex intègre un QR Code contenant toutes les données critiques (Référence S... + Montant COD + Téléphone + Type Service).

- Même en zone blanche ou en sous-sol, le livreur peut scanner le colis, valider Colis livré, photographier un chèque (Livré Chq) et enregistrer l'encaissement. L'action est inscrite dans une file locale chiffrée et synchronisée automatiquement dès le rétablissement du réseau.

# 7.2. Scanner Caméra Ultra-Rapide (Moteur ML Kit / ZXing avec Lampe Torche)

Le déclencheur d'acquisition (bouton flottant orange) active un lecteur optimisé capable de décoder des codes-barres abîmés, froissés ou sous film transparent en **moins de 0,2 seconde**, avec déclenchement automatique du flash en conditions de faible luminosité.

# 7.3. Gestion Énergétique & Traçage Adaptatif

Le service d'arrière-plan de géolocalisation adapte sa fréquence selon le contexte : rafraîchissement continu en déplacement (toutes les 20 secondes) et bascule en veille prolongée lors des arrêts de plus de 5 minutes ou dès la clôture de la tournée.
