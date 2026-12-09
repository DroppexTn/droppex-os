-- CreateEnum
CREATE TYPE "identity"."Locale" AS ENUM ('fr', 'en', 'ar');

-- AlterTable
ALTER TABLE "identity"."users" ADD COLUMN     "locale" "identity"."Locale" NOT NULL DEFAULT 'fr';
