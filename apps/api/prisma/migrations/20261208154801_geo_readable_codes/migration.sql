-- Codes lisibles des gouvernorats et des agences : nom complet en MAJUSCULES et tiret bas (décision n° 44).
-- Le code INS des gouvernorats est gardé dans ins_code.

-- Gouvernorats : l'ancien code (INS) passe dans ins_code
ALTER TABLE "geo"."governorates" ADD COLUMN "ins_code" TEXT;
UPDATE "geo"."governorates" SET "ins_code" = "code";
UPDATE "geo"."governorates" SET "code" = CASE "ins_code"
  WHEN '11' THEN 'TUNIS'       WHEN '12' THEN 'ARIANA'     WHEN '13' THEN 'BEN_AROUS'
  WHEN '14' THEN 'MANOUBA'     WHEN '21' THEN 'NABEUL'     WHEN '22' THEN 'ZAGHOUAN'
  WHEN '23' THEN 'BIZERTE'     WHEN '31' THEN 'BEJA'       WHEN '32' THEN 'JENDOUBA'
  WHEN '33' THEN 'LE_KEF'      WHEN '34' THEN 'SILIANA'    WHEN '41' THEN 'SOUSSE'
  WHEN '42' THEN 'MONASTIR'    WHEN '43' THEN 'MAHDIA'     WHEN '51' THEN 'SFAX'
  WHEN '61' THEN 'KAIROUAN'    WHEN '62' THEN 'KASSERINE'  WHEN '63' THEN 'SIDI_BOUZID'
  WHEN '71' THEN 'GABES'       WHEN '72' THEN 'MEDENINE'   WHEN '73' THEN 'TATAOUINE'
  WHEN '81' THEN 'GAFSA'       WHEN '82' THEN 'TOZEUR'     WHEN '83' THEN 'KEBILI'
  ELSE "code" END;
ALTER TABLE "geo"."governorates" ALTER COLUMN "ins_code" SET NOT NULL;
CREATE UNIQUE INDEX "governorates_ins_code_key" ON "geo"."governorates"("ins_code");

-- Agences : abréviation -> nom complet
UPDATE "geo"."branches" SET "code" = CASE "code"
  WHEN 'TUN' THEN 'TUNIS'      WHEN 'SOU' THEN 'SOUSSE'    WHEN 'JEN' THEN 'JENDOUBA'
  WHEN 'GAF' THEN 'GAFSA'      WHEN 'MED' THEN 'MEDENINE'  WHEN 'SBZ' THEN 'SIDI_BOUZID'
  WHEN 'NAB' THEN 'NABEUL'     WHEN 'SFX' THEN 'SFAX'
  ELSE "code" END;
