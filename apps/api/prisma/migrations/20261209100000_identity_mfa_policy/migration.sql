-- Décision n° 49 : double authentification selon le rôle (par défaut), ou activée / désactivée à la création.

-- CreateEnum
CREATE TYPE "identity"."MfaPolicy" AS ENUM ('ROLE', 'ENABLED', 'DISABLED');

-- AlterTable
ALTER TABLE "identity"."users" ADD COLUMN     "mfa_policy" "identity"."MfaPolicy" NOT NULL DEFAULT 'ROLE';
