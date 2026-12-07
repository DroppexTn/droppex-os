# Référentiel Commun Opérations, Finance, SAV, Flotte, RH & Équipe Technique

Ce document recense et explique de manière exhaustive l'ensemble des abréviations, codes d'états, préfixes de numérotation, règles de gestion et acronymes métiers utilisés dans tous les Cahiers des Charges Fonctionnels de **Droppex OS**.

1\. Les États du Cycle de Vie d'un Colis (Machine à États Opérationnelle)

Ces codes courts sont utilisés dans la base de données, sur les écrans de scan des dépôts (quai et magasin) et sur les tableaux de suivi pour tracer la position physique et financière exacte de chaque colis :

| Abréviation                 | Signification Complète                | Explication Métier & Déclencheur                                                                                                                                                                 | Origine            |
|-----------------------------|---------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| **EXCR**                    | **Expédition Créée**                  | Le colis vient d'être saisi par le marchand (ou importé par Excel/API). C'est encore un brouillon chez le client, non visible dans les opérations de tri tant qu'il n'est pas validé en Pick-up. | Cahier V4.0        |
| **END**                     | **Enlèvement Demandé**                | Le marchand a coché le colis et généré son Manifeste de Pick-up (L...). Le colis devient un « Colis Actif » (Active Parcel) à ramasser par le livreur.                                           | Cahier V4.0        |
| **RAM**                     | **Ramassé**                           | Le livreur a scanné le manifeste L... ou le colis S... chez l'expéditeur. Le colis est dans le véhicule en route vers le dépôt Droppex.                                                          | Ajout V5.0         |
| **EDEP** (ou **ENT_DEP**)   | **Entrée Dépôt**                      | Le colis a été bippé par le magasinier à son arrivée au quai du Hub/Agence d'origine (avec contrôle contradictoire de la taille Petit / Moyen / Grand).                                          | Ajout V5.0         |
| **TRNS** (ou **TR_INT**)    | **En Transit Inter-Dépôt**            | Le colis voyage dans un sac scellé (Linehaul) entre deux agences régionales (ex. du Hub de Sousse vers l'Agence de Tunis ou Sfax).                                                               | Ajout V5.0         |
| **RDEP** (ou **ENT_DEST**)  | **Reçu Dépôt Destination**            | Le colis a été scanné à son arrivée dans l'agence régionale qui va effectuer la livraison finale au destinataire.                                                                                | Ajout V5.0         |
| **ENCR** (ou **ASGN**)      | **En Cours de Livraison** *(Affecté)* | Le colis est affecté sur la feuille de route (Runsheet R...) d'un livreur et est sorti du dépôt pour être livré aujourd'hui.                                                                     | Ajout V5.0         |
| **TNT1 / TNT2**             | **Tentative Échouée 1 ou 2**          | Le livreur n'a pas pu livrer (client injoignable, absent ou report demandé). Le colis rentre au dépôt pour une nouvelle tentative ou déclenche une alerte *Live Rescue*.                         | Ajout V5.0         |
| **RET_DEP**                 | **Retourné Dépôt**                    | Action sur l'App. Livreur indiquant qu'un colis non livré en tournée est rapporté physiquement au magasin du dépôt le soir.                                                                      | Cahier V4.0        |
| **LIVR**                    | **Livré** *(Espèces ou Chèque)*       | Le colis a été remis au client final. Se décline en base de données sous **LIV_ESP** (*Livré Espèces*) et **LIV_CHQ** (*Livré Chèque*).                                                          | Ajout V5.0         |
| **Livré Chq**               | **Livré contre Chèque**               | Bouton de l'App. Livreur lorsque le destinataire paie par chèque (déclenche la prise de photo obligatoire du chèque recto).                                                                      | Cahier V4.0        |
| **ENCS** (ou **ENC_DEP**)   | **Encaissé Dépôt**                    | Le caissier de l'agence a validé la remise physique des espèces (ou du chèque) lors du débrief du livreur le soir. L'argent est sécurisé en caisse agence.                                       | Ajout V5.0         |
| **PAYE** (ou **PAY_CLT**)   | **Payé & Facturé Client**             | Le service Finance a exécuté le virement bancaire vers le RIB du marchand et généré sa facture officielle (FACTURE Droppex.pdf).                                                                 | Ajout V5.0         |
| **PRTR** (ou **RTRN_PREP**) | **Préparation Retour Expéditeur**     | Après 3 échecs, un refus définitif (Retour source) ou une annulation, le colis est placé au dépôt dans le bac des retours à renvoyer au marchand.                                                | Cahier V4.0 / V5.0 |
| **RTRN**                    | **Retour en Transit**                 | Le lot de colis retours (L...) a quitté le dépôt et est en route vers l'entrepôt du marchand expéditeur (génère le Code à 5 lettres).                                                            | Cahier V4.0        |
| **REX**                     | **Reçu Expéditeur**                   | État final d'un retour : l'expéditeur a validé la bonne réception de son lot retour en communiquant le **Code à 5 lettres** au livreur.                                                          | Cahier V4.0        |
| **ANNL**                    | **Annulé**                            | Expédition annulée par le marchand avant son départ ou bloquée à chaud via la plainte *« Annulez la livraison »*.                                                                                | Ajout V5.0         |
| **PERDU**                   | **Colis Perdu (Litige)**              | Colis déclaré officiellement perdu après enquête inter-dépôts de 72h, déclenchant la procédure d'indemnisation financière.                                                                       | Ajout V5.0         |

2\. Les Préfixes de Numérotation & Références Documentaires

Ces lettres placées devant les numéros à 10 chiffres sur les codes-barres permettent au système et aux opérateurs d'identifier immédiatement la nature du document scanné :

| Préfixe  | Exemple     | Signification                        | Utilité dans Droppex OS                                                                                                                                         |
|----------|-------------|--------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **S...** | S4568765437 | **Shipment (Colis Standard)**        | Référence unique d'un colis. S'il y a 3 cartons pour le même envoi, les sous-étiquettes portent S4568765437-1/3, 2/3, 3/3.                                      |
| **E...** | E4568765437 | **Échange (Colis Retour d'Échange)** | Référence générée automatiquement pour tracer l'ancien article que le livreur doit récupérer chez le client lors d'un service Livraison + Échange.              |
| **L...** | L4568765437 | **Lot / Manifeste**                  | Regroupement de plusieurs colis : utilisé pour le Manifeste de Pick-up client (L...), le Lot Retour (L-RET-...) ou un Sac de transit inter-agences (L-SAC-...). |
| **P...** | P4568765437 | **Plainte (Ticket SAV)**             | Référence de suivi d'une réclamation ouverte par un client auprès du Service Client.                                                                            |
| **R...** | R1000000042 | **Runsheet (Feuille de Route)**      | Référence unique de la feuille de tournée quotidienne affectée à un livreur le matin et débriefée le soir.                                                      |
| **F...** | F2026000812 | **Facture / État Financier**         | Référence d'un arrêté de compte client liant le fichier Etat_Client.xlsx, la FACTURE Droppex.pdf et le virement bancaire.                                       |

3\. Les États du « Circuit des Chèques » (Module 3 Finance)

Utilisés spécifiquement pour tracer les chèques papier récupérés par les livreurs (Livré Chq) jusqu'à leur remise en main propre au marchand :

| Code État Chèque | Signification                       | Explication                                                                                                      |
|------------------|-------------------------------------|------------------------------------------------------------------------------------------------------------------|
| **CHQ_LIVREUR**  | **Chèque en Poche Livreur**         | Le livreur vient de livrer le colis, a pris le chèque en photo sur l'application et le détient dans sa sacoche.  |
| **CHQ_AGENCE**   | **Chèque en Coffre Agence**         | Le caissier de l'agence a récupéré le chèque physique des mains du livreur lors du débrief financier du soir.    |
| **CHQ_TRANSIT**  | **Chèque en Transit Inter-Agences** | Le chèque voyage dans une pochette scellée sécurisée vers l'agence de la ville de l'expéditeur (ou le Siège).    |
| **CHQ_DISPO**    | **Chèque Disponible**               | Le chèque est arrivé à l'agence de l'expéditeur ; le marchand reçoit une notification l'invitant à le récupérer. |
| **CHQ_REMIS**    | **Chèque Remis à l'Expéditeur**     | Le chèque papier a été remis au marchand contre signature de décharge ou code à 5 caractères.                    |

4\. Les Abréviations Métier Logistique, Finance, Flotte & Fiscalité Tunisienne

Utilisées dans les formules de calcul et les règles de gestion des différents départements :

| Abréviation           | Signification                                                                         | Explication dans le contexte Droppex                                                                                                         |
|-----------------------|---------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------|
| **COD**               | **Cash On Delivery** *(Contre-Remboursement)*                                         | Montant en Dinars (TND) que le livreur doit encaisser auprès du destinataire final lors de la remise du colis.                               |
| **PUDO**              | **Pick-Up & Drop-Off** *(Point Relais)*                                               | Terme logistique désignant un **Droppex Office** où l'on peut déposer (Drop-off) ou retirer (Pick-up) un colis.                              |
| **Linehaul**          | **Traction / Navette Inter-Dépôts**                                                   | Transport inter-régional (camion navette) qui transfère les sacs scellés de colis entre le Hub Central et les agences régionales.            |
| **Cut-off**           | **Heure Limite Opérationnelle**                                                       | Heure limite (ex. 14h00) avant laquelle un marchand doit valider sa demande de Pick-up pour être ramassé le jour même.                       |
| **SLA**               | **Service Level Agreement** *(Engagement de Délai)*                                   | Délai maximal fixé à une équipe pour traiter une opération (ex. répondre à une plainte urgente en moins de 15 minutes ou livrer en 24h/48h). |
| **OTP**               | **One-Time Password** *(Code à usage unique)*                                         | Code de sécurité temporaire envoyé par SMS (ex. code à 4 chiffres pour réactiver un compte ou code à 5 lettres pour valider un retour REX).  |
| **RNE / Patente**     | **Registre National des Entreprises**                                                 | Identifiant légal et fiscal obligatoire en Tunisie pour les sociétés (Personne Morale), les fournisseurs flotte et les Droppex Office.       |
| **CIN**               | **Carte d'Identité Nationale**                                                        | Numéro à 8 chiffres obligatoire pour les expéditeurs particuliers (Personne Physique), les retraits en relais et les dossiers RH.            |
| **TVA / HT / TTC**    | **Taxe sur la Valeur Ajoutée / Hors Taxes / Toutes Taxes Comprises**                  | Mentions fiscales calculées automatiquement sur FACTURE Droppex.pdf (avec le Droit de Timbre Fiscal de 1,000 DT).                            |
| **RAS**               | **Retenue à la Source**                                                               | Déduction fiscale légale en Tunisie appliquée sur les règlements des sous-traitants ou par les clients B2B en facturation mensuelle.         |
| **CNSS / IRPP / CSS** | **Caisse Nationale de Sécurité Sociale / Impôt sur le Revenu / Contribution Sociale** | Cotisations sociales et fiscales tunisiennes calculées dans le Module 7 (RH & Paie).                                                         |
| **CIVP / Karama**     | **Contrat d'Initiation à la Vie Professionnelle**                                     | Types de contrats de travail subventionnés en Tunisie gérés dans le Module 7 (RH).                                                           |

5\. Les Codes de Règles de Gestion & Abréviations Techniques

Dans les cahiers des charges détaillés, chaque règle critique possède un code unique pour faciliter le suivi par l'équipe de développement et de test (QA) :

- **RG-OP-01 / 02 :** **R**ègle de **G**estion — **Op**érations (ex. heure limite de Pick-up, gestion des écarts de quantité au ramassage chez le client).

- **RG-FIN-01 / 02 :** **R**ègle de **G**estion — **Fin**ance (ex. indépendance du paiement marchand en cas d'écart de caisse d'un livreur).

- **RG-FLT-01 / RG-CARB-01 :** **R**ègle de **G**estion — **Fl**o**t**te et **Carb**urant (ex. signalement d'un véhicule dont l'assurance est expirée, interdiction formelle de saisir un kilométrage inférieur à celui de la veille).

- **RG-SAV-ANNL :** **R**ègle de **G**estion — **SAV Ann**u**l**ation (ex. coupe-circuit bloquant le bouton Colis livré sur l'application du livreur si le colis est annulé en cours de route).

- **RG-RH-OP-01 / RG-PAIE-FORCE :** **R**ègle de **G**estion — **RH** & **Paie** (ex. verrouillage automatique d'un livreur en congé sur les Runsheets, traçabilité obligatoire des *frais de livraison forcés* dans le calcul du salaire).

- **RG-LITE-15J :** **R**ègle de **G**estion — **Lite 15 J**ours (mise en veille automatique après 15 jours sans connexion et réactivation par SMS OTP).

- **RBAC :** **Role-Based Access Control** (Gestion des permissions par rôle : *Lecture seule*, *Édition*, *Validation*, *Masqué*).

- **Order ID / SKU :** Numéro de commande interne du site e-commerce du marchand (Shopify/WooCommerce) ou référence article.

- **Churn :** Taux d'attrition (perte d'un client e-commerçant qui baisse son volume ou cesse d'expédier avec Droppex).
