-- Sidi Bouzid devient Bouzid : gouvernorat (INS 63), agence et zones, noms et codes (décision n° 62).
-- Les lignes existantes sont renommées pour que le seed (agence par code, zone par nom) n'en crée pas de nouvelles.

UPDATE "geo"."governorates" SET "code" = 'BOUZID', "name" = 'Bouzid' WHERE "ins_code" = '63';

UPDATE "geo"."branches" SET "code" = 'BOUZID', "name" = 'Agence Bouzid' WHERE "code" = 'SIDI_BOUZID';

UPDATE "geo"."delegations" SET "name" = 'Bouzid ' || substr("name", 13)
WHERE "name" IN ('Sidi Bouzid Est', 'Sidi Bouzid Ouest')
  AND "governorate_id" = (SELECT "id" FROM "geo"."governorates" WHERE "ins_code" = '63');
