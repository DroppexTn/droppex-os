-- Décision n° 93 : commercial responsable d'un compte client (clôt la question n° 76).
ALTER TABLE "accounts"."accounts" ADD COLUMN "sales_rep_id" UUID;

CREATE INDEX "accounts_sales_rep_id_idx" ON "accounts"."accounts"("sales_rep_id");

-- Comptes existants : l'auteur de la création, s'il a le rôle Commercial ; sinon sans responsable
-- (visible des seuls utilisateurs à `accounts` Validation, qui l'attribuent).
UPDATE "accounts"."accounts" AS a
SET "sales_rep_id" = al."actor_user_id"
FROM "platform"."audit_log" AS al
WHERE al."action" = 'accounts.account.created'
  AND al."target_id" = a."id"::text
  AND al."actor_user_id" IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM "identity"."user_roles" AS ur
    JOIN "identity"."roles" AS r ON r."id" = ur."role_id"
    WHERE ur."user_id" = al."actor_user_id" AND r."code" = 'COMMERCIAL' AND r."deleted_at" IS NULL
  );
