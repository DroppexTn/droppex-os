-- Sous-comptes (boutiques) des comptes clients Pro Sender (DS-04 §10.1, DS-03 §1.1 🔒 PRO ; DAT §7
-- `sub_accounts`) : une marque du compte maître avec son nom commercial et son logo (`platform.files`,
-- usage SUB_ACCOUNT_LOGO). Création libre par le gérant Pro (décision n° 104) ; gardées mais gelées au
-- retour en Lite (décision n° 105) ; suppression douce (décision n° 67). Le nom est unique dans le
-- compte sans tenir compte de la casse, contrôlé par l'application dans la transaction (comme les
-- autres identifiants libérés à la suppression). Pas encore : pickup_addresses.sub_account_id,
-- entrepôts (DS-04 §10.2).

-- AlterEnum
ALTER TYPE "platform"."FilePurpose" ADD VALUE 'SUB_ACCOUNT_LOGO';

-- CreateTable
CREATE TABLE "accounts"."sub_accounts" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "business_name" TEXT NOT NULL,
    "logo_file_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "sub_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sub_accounts_logo_file_id_key" ON "accounts"."sub_accounts"("logo_file_id");

-- CreateIndex
CREATE INDEX "sub_accounts_account_id_idx" ON "accounts"."sub_accounts"("account_id");

-- AddForeignKey
ALTER TABLE "accounts"."sub_accounts" ADD CONSTRAINT "sub_accounts_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
