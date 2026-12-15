-- E-mail facultatif sur le compte client (décision n° 98, révise la n° 78)

-- AlterTable
ALTER TABLE "accounts"."accounts" ALTER COLUMN "email" DROP NOT NULL;
