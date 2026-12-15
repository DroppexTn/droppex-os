-- Nombre de livraisons du Pack Prépayé (DS-07 §3.1, décision n° 97)

-- AlterTable
ALTER TABLE "accounts"."accounts" ADD COLUMN "prepaid_balance" INTEGER;

-- Comptes déjà en Pack Prépayé (données de démonstration) : pack de départ de 100 livraisons
UPDATE "accounts"."accounts" SET "prepaid_balance" = 100 WHERE "billing_mode" = 'PREPAID';

-- Rempli en Pack Prépayé seulement, de 1 à 100 000
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_prepaid_balance_check"
  CHECK (
    ("billing_mode" = 'PREPAID') = ("prepaid_balance" IS NOT NULL)
    AND ("prepaid_balance" IS NULL OR "prepaid_balance" BETWEEN 1 AND 100000)
  );
