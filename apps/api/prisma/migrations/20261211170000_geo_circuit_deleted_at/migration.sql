-- Décision n° 69 : la suppression douce d'un circuit remplace son archivage. Un circuit supprimé garde sa
-- ligne (historique, audit) ; il disparaît des lectures, ses délégations sont détachées et son code est
-- libéré dans l'agence (remis à NULL : l'index unique (branch_id, code) accepte plusieurs NULL).
ALTER TABLE "geo"."circuits" ALTER COLUMN "code" DROP NOT NULL;
ALTER TABLE "geo"."circuits" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);

-- Les circuits déjà archivés deviennent des circuits supprimés, à la même date
UPDATE "geo"."circuits" SET "deleted_at" = "archived_at", "code" = NULL WHERE "archived_at" IS NOT NULL;

-- Par sécurité : aucune délégation ne reste rattachée à un circuit supprimé
UPDATE "geo"."delegations" SET "default_circuit_id" = NULL, "version" = "version" + 1
WHERE "default_circuit_id" IN (SELECT "id" FROM "geo"."circuits" WHERE "deleted_at" IS NOT NULL);

ALTER TABLE "geo"."circuits" DROP COLUMN "archived_at";
