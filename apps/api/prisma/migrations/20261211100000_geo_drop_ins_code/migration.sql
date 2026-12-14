-- Code INS des gouvernorats supprimé : absent des SFD et du DAT (décision n° 63).
-- Le seed retrouve désormais chaque gouvernorat par son code lisible.
DROP INDEX "geo"."governorates_ins_code_key";
ALTER TABLE "geo"."governorates" DROP COLUMN "ins_code";
