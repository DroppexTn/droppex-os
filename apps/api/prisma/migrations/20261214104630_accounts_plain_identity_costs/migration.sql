-- Module accounts (choix du maître d'ouvrage du 14/12/2026) :
-- n° 80 CIN et RIB en clair (écart au DAT §7, §11) ; n° 81 taille de colis par défaut, coût de
-- livraison et coût de retour en millimes (remplace la table tariffs du DAT §7) ; n° 82 mode de
-- reversement du COD (espèces ou virement) ; n° 83 liens de réseaux sociaux facultatifs.
-- Table encore vide (aucune route) : les colonnes NOT NULL s'ajoutent sans valeur par défaut.

-- CreateEnum
CREATE TYPE "accounts"."ParcelSize" AS ENUM ('P', 'M', 'G', 'TG');

-- CreateEnum
CREATE TYPE "accounts"."PayoutMethod" AS ENUM ('CASH', 'BANK_TRANSFER');

-- Le contrôle de la personne physique portait sur cin_enc et cin_hash : recréé plus bas sur cin
ALTER TABLE "accounts"."accounts" DROP CONSTRAINT "accounts_individual_identity_check";

-- DropIndex
DROP INDEX "accounts"."accounts_cin_hash_idx";

-- AlterTable
ALTER TABLE "accounts"."accounts" DROP COLUMN "cin_enc",
DROP COLUMN "cin_hash",
DROP COLUMN "rib_enc",
ADD COLUMN     "cin" TEXT,
ADD COLUMN     "default_parcel_size" "accounts"."ParcelSize" NOT NULL,
ADD COLUMN     "delivery_cost_millimes" BIGINT NOT NULL,
ADD COLUMN     "facebook_url" TEXT,
ADD COLUMN     "instagram_url" TEXT,
ADD COLUMN     "payout_method" "accounts"."PayoutMethod" NOT NULL,
ADD COLUMN     "return_cost_millimes" BIGINT NOT NULL,
ADD COLUMN     "rib" TEXT,
ADD COLUMN     "tiktok_url" TEXT,
ADD COLUMN     "website_url" TEXT;

-- CreateIndex (non unique : AV-37)
CREATE INDEX "accounts_cin_idx" ON "accounts"."accounts"("cin");

-- Décisions n° 73 et 74 : personne physique = CIN et date de naissance obligatoires
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_individual_identity_check"
    CHECK ("fiscal_type" <> 'INDIVIDUAL' OR ("cin" IS NOT NULL AND "birth_date" IS NOT NULL));

-- Décision n° 81 : coûts en millimes, positifs ou nuls
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_costs_check"
    CHECK ("delivery_cost_millimes" >= 0 AND "return_cost_millimes" >= 0);
