-- Décision n° 55 : la 2FA se règle sur le compte seulement (activée ou désactivée) ; le rôle ne fait plus
-- que la proposer à la création (`roles.mfa_required`, lecture seule). Remplace la décision n° 49.

-- AlterTable
ALTER TABLE "identity"."users" ADD COLUMN     "mfa_enabled" BOOLEAN NOT NULL DEFAULT false;

-- Chaque compte garde sa 2FA effective du moment : activée, ou selon un rôle qui l'exige
UPDATE "identity"."users" AS u
SET "mfa_enabled" = true
WHERE u."mfa_policy" = 'ENABLED'
   OR (
     u."mfa_policy" = 'ROLE'
     AND EXISTS (
       SELECT 1
       FROM "identity"."user_roles" ur
       JOIN "identity"."roles" r ON r."id" = ur."role_id"
       WHERE ur."user_id" = u."id" AND r."mfa_required"
     )
   );

-- AlterTable
ALTER TABLE "identity"."users" DROP COLUMN "mfa_policy";

-- DropEnum
DROP TYPE "identity"."MfaPolicy";
