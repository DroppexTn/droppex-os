# Spécifications fonctionnelles détaillées (SFD) — V5.0

**Lecture seule.** Copies exactes des 10 cahiers fonctionnels officiels (DS-01 à DS-10), importées le 2026-12-07 depuis `droppex-projects/docs/Spécifications Fonctionnelles Détaillées (droppex)/`. Ne jamais modifier ces fichiers : une erreur ou un manque dans un cahier va dans [../open-questions.md](../open-questions.md).

Ils disent **quoi** construire (écrans, règles RG-…, formules F-…, états). Le **comment** est dans [../technical/cahier-technique-v5.md](../technical/cahier-technique-v5.md).

| Réf. | Fichier | Sujet | Modules serveur (DAT §5) | Application |
| --- | --- | --- | --- | --- |
| DS-01 | [ds-01-abreviations-etats-codes.md](ds-01-abreviations-etats-codes.md) | Glossaire : états du colis, préfixes S/E/L/P/R/F, chèques, abréviations, codes RG | tous | toutes |
| DS-02 | [ds-02-tms-core.md](ds-02-tms-core.md) | TMS Core : découpage territorial, géocodage, affectation des ramassages, quai EDEP, tri, sacs, RDEP, Runsheets, retours, inventaire | `geo`, `pickup`, `hub`, `lastmile`, `returns` | backoffice |
| DS-03 | [ds-03-dropship-lite.md](ds-03-dropship-lite.md) | Dropship Lite (1 à 25 colis/jour) : menus, création, Smart Paste, Pick-up, retours REX, plaintes, Bank, RG-LITE-15J, upsell | `accounts`, `shipments`, `pickup`, `returns`, `care`, `finance` | portal |
| DS-04 | [ds-04-dropship-pro-sender.md](ds-04-dropship-pro-sender.md) | Dropship Pro Sender : équipe et droits, création avancée, entrepôt et thermique, Live Rescue, retours, trésorerie, multi-boutiques | `accounts`, `shipments`, `care`, `finance`, `integrations` | portal |
| DS-05 | [ds-05-droppex-office.md](ds-05-droppex-office.md) | Droppex Office (points relais, guichets) : envoi 4 blocs, dépôt marchands, stock relais, retraits, caisse, commissions | `offices`, `accounts`, `finance` | portal |
| DS-06 | [ds-06-application-livreur.md](ds-06-application-livreur.md) | Application Livreur : check-in, Scan-to-Van, carte, actions, Pick-up, caisse, Fast-Pass, performance, hors réseau | `lastmile`, `debrief`, `fleet` | driver |
| DS-07 | [ds-07-admin-hub-finance.md](ds-07-admin-hub-finance.md) | Admin Hub & Finance : M1 Direction, M2 Opérations, M3 Finance, M4 Flotte, M5 SAV, M6 Accès/CRM, M7 RH & Paie | `control-tower`, `finance`, `crm`, `hr`, … | backoffice |
| DS-08 | [ds-08-operations-hub-agences.md](ds-08-operations-hub-agences.md) | Opérations Hub, agences : dispatch Pick-up, quai, sacs, Runsheet Builder, double débrief, DailyCash, instance TNT1/TNT2, lots retours | `pickup`, `hub`, `lastmile`, `debrief`, `returns` | backoffice |
| DS-09 | [ds-09-flotte.md](ds-09-flotte.md) | Flotte : véhicules, documents, fournisseurs, entretiens, carburant (formules corrigées F-08 à F-11), amendes | `fleet` | backoffice, driver |
| DS-10 | [ds-10-sav.md](ds-10-sav.md) | SAV : plaintes et SLA, modifications à chaud A/B/C, annulations RG-SAV-ANNL, circuit des échanges, perte et avarie, notifications | `care`, `notifications` | backoffice, portal |

## Fichiers d'origine

| Réf. | Nom d'origine |
| --- | --- |
| DS-01 | V_ABRÉVIATIONS_ÉTATS_CODES_DROPPEX_OS_V5.0.md |
| DS-02 | V_DROPPEX_TMS_CORE_V5.0.md |
| DS-03 | DROPSHIP_LITE_V5.0_DROPPEX.md |
| DS-04 | V_Dropship_Pro_Sender_V5.0_Droppex.md |
| DS-05 | V_DROPPEX_OFFICE_V5.0_POINTS_RELAIS_GUICHETS_PARTENAIRES.md |
| DS-06 | V_Application_Livreur_V5.0_Droppex.md |
| DS-07 | Admin_Droppex_Hub_Finance_V5.0_Droppex.md |
| DS-08 | OPÉRATIONS_HUB_CENTRAL_AGENCES_SMART_DISPATCH_DOUBLE_DÉBRIEF.md |
| DS-09 | V_FLOTTE_ENTRETIEN_AMENDES_CARBURANT_CORRIGÉ.md |
| DS-10 | V_SPÉCIFICATIONS_FONCTIONNELLES_DÉTAILLÉES_MODULE_5_SERVICE_CLIENT_SAV_CIRCUIT_DES_ÉCHANGES_ANNULATIONS_ET_MODIFICATIONS.md |

## À savoir

- Les renvois « §x.y » du cahier technique visent le *Cahier des Charges Technique Unifié V5.0* (03/12/2026), **non fourni** ici : retrouver le passage dans le DS correspondant ci-dessus.
- Le cahier *Iberis HR x Droppex*, cité par DS-07 Module 7 (paie), n'est pas fourni (AV-26).
- Contradictions connues entre cahiers (réception d'un sac, motifs Live Rescue, COD en Live Rescue, retrait relais avec COD) : cahier technique §21.
