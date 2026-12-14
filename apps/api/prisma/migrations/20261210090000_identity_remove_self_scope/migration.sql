-- Décision n° 57 : le périmètre SELF (« soi-même ») est retiré. Les lignes SELF sont supprimées ;
-- les comptes concernés gardent leurs autres périmètres (le livreur reste rattaché à son agence) et
-- leurs jetons d'accès en cours sont invalidés (`auth_version`, DAT §10).
UPDATE "identity"."users"
SET "auth_version" = "auth_version" + 1, "version" = "version" + 1
WHERE "id" IN (SELECT "user_id" FROM "identity"."user_scopes" WHERE "scope_type" = 'SELF');

DELETE FROM "identity"."user_scopes" WHERE "scope_type" = 'SELF';

-- PostgreSQL ne retire pas une valeur d'un type énuméré : le type est recréé sans SELF.
ALTER TYPE "identity"."ScopeType" RENAME TO "ScopeType_old";
CREATE TYPE "identity"."ScopeType" AS ENUM ('GLOBAL', 'BRANCH', 'ACCOUNT', 'SUB_ACCOUNT', 'WAREHOUSE', 'OFFICE');
ALTER TABLE "identity"."user_scopes"
  ALTER COLUMN "scope_type" TYPE "identity"."ScopeType" USING ("scope_type"::text::"identity"."ScopeType");
DROP TYPE "identity"."ScopeType_old";
