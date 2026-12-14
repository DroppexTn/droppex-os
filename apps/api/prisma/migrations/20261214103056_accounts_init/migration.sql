-- Module accounts, premier lot (DS-07 §6.1 Access Management, DAT §7 « accounts et crm ») :
-- comptes clients et adresses de ramassage. Champs obligatoires : décision n° 78 ; offre Lite par
-- défaut (n° 72) ; statuts ACTIVE et DISABLED (n° 79) ; suppression douce (n° 67).
-- Pas encore : tariffs (question n° 75), sub_accounts, catalogue_items (étape 5).

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "accounts";

-- CreateEnum
CREATE TYPE "accounts"."AccountOffer" AS ENUM ('LITE', 'PRO');

-- CreateEnum
CREATE TYPE "accounts"."AccountStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "accounts"."FiscalType" AS ENUM ('INDIVIDUAL', 'COMPANY');

-- CreateEnum
CREATE TYPE "accounts"."ClientType" AS ENUM ('E_COMMERCE', 'B2B', 'C2C');

-- CreateEnum
CREATE TYPE "accounts"."BillingMode" AS ENUM ('DIRECT', 'MONTHLY', 'PREPAID');

-- CreateTable
CREATE TABLE "accounts"."accounts" (
    "id" UUID NOT NULL,
    "offer" "accounts"."AccountOffer" NOT NULL DEFAULT 'LITE',
    "status" "accounts"."AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "branch_id" UUID NOT NULL,
    "governorate_id" UUID NOT NULL,
    "delegation_id" UUID NOT NULL,
    "owner_name" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "legal_name" TEXT,
    "address" TEXT NOT NULL,
    "postal_code" TEXT,
    "phone1" TEXT NOT NULL,
    "phone2" TEXT,
    "email" TEXT NOT NULL,
    "fiscal_type" "accounts"."FiscalType" NOT NULL,
    "patente" TEXT,
    "rne" TEXT,
    "cin_enc" TEXT,
    "cin_hash" TEXT,
    "birth_date" DATE,
    "client_type" "accounts"."ClientType" NOT NULL,
    "product_nature" TEXT,
    "billing_mode" "accounts"."BillingMode" NOT NULL,
    "rib_enc" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts"."pickup_addresses" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "label" TEXT,
    "address" TEXT NOT NULL,
    "delegation_id" UUID NOT NULL,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "pickup_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "accounts_branch_id_idx" ON "accounts"."accounts"("branch_id");

-- CreateIndex
CREATE INDEX "accounts_cin_hash_idx" ON "accounts"."accounts"("cin_hash");

-- CreateIndex
CREATE INDEX "pickup_addresses_account_id_idx" ON "accounts"."pickup_addresses"("account_id");

-- AddForeignKey
ALTER TABLE "accounts"."pickup_addresses" ADD CONSTRAINT "pickup_addresses_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Décisions n° 73 et 74 : personne physique = CIN et date de naissance obligatoires ; personne
-- morale = RNE obligatoire. Contrôlé par le serveur et, en défense, par la base.
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_individual_identity_check"
    CHECK ("fiscal_type" <> 'INDIVIDUAL' OR ("cin_enc" IS NOT NULL AND "cin_hash" IS NOT NULL AND "birth_date" IS NOT NULL));
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_company_identity_check"
    CHECK ("fiscal_type" <> 'COMPANY' OR "rne" IS NOT NULL);
