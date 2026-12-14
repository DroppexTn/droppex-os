-- Décisions n° 67 et 68 : une agence supprimée garde sa ligne (historique, audit) ; elle disparaît des
-- lectures et son code est libéré (remis à NULL : l'index unique accepte plusieurs NULL).
ALTER TABLE "geo"."branches" ALTER COLUMN "code" DROP NOT NULL;
ALTER TABLE "geo"."branches" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);
