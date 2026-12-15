-- Décision n° 99 (choix du maître d'ouvrage le 15/12/2026, révise la n° 81) : la taille de colis
-- par défaut quitte le compte client ; le compte porte les suppléments de taille Moyen et Grand,
-- ajoutés au coût de livraison de base (DS-03 §4.2 « Tarif de base + 3 DT / + 6 DT », DS-08 §3.2).
-- Les comptes existants reçoivent les valeurs des cahiers (3 DT et 6 DT), puis la valeur par
-- défaut est retirée : l'application fournit toujours les deux montants.

-- AlterTable
ALTER TABLE "accounts"."accounts"
ADD COLUMN     "medium_supplement_millimes" BIGINT NOT NULL DEFAULT 3000,
ADD COLUMN     "large_supplement_millimes" BIGINT NOT NULL DEFAULT 6000;

ALTER TABLE "accounts"."accounts"
ALTER COLUMN "medium_supplement_millimes" DROP DEFAULT,
ALTER COLUMN "large_supplement_millimes" DROP DEFAULT;

ALTER TABLE "accounts"."accounts" DROP COLUMN "default_parcel_size";

-- DropEnum
DROP TYPE "accounts"."ParcelSize";

-- Décisions n° 81 et 99 : coûts et suppléments en millimes, positifs ou nuls
ALTER TABLE "accounts"."accounts" DROP CONSTRAINT "accounts_costs_check";
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_costs_check"
    CHECK (
        "delivery_cost_millimes" >= 0
        AND "return_cost_millimes" >= 0
        AND "medium_supplement_millimes" >= 0
        AND "large_supplement_millimes" >= 0
    );
