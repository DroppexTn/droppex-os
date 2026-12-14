-- Gouvernorats et zones modifiables par l'administrateur, la base fait foi (décision n° 64).
-- Gouvernorat : verrou optimiste pour le renommage (le code ne change pas).
ALTER TABLE "geo"."governorates" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- Zone : nom d'origine dans la liste officielle, pour que le seed la retrouve après un renommage.
ALTER TABLE "geo"."delegations" ADD COLUMN "source_name" TEXT;
UPDATE "geo"."delegations" SET "source_name" = "name";
ALTER TABLE "geo"."delegations" ALTER COLUMN "source_name" SET NOT NULL;
CREATE UNIQUE INDEX "delegations_governorate_id_source_name_key" ON "geo"."delegations"("governorate_id", "source_name");
