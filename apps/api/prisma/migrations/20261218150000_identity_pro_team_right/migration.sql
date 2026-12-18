-- Décision n° 106 : le Gérant Pro gère son équipe depuis le portail (DS-04 §3) : fonction `pro.team`
-- au niveau Validation. La ligne existait déjà à HIDDEN (le catalogue portait `pro.team` avant que le
-- rôle livré ne la reçoive) et le seed ne remplace jamais une ligne gardée (décision n° 50) : seule la
-- ligne encore à HIDDEN du rôle livré est relevée.
UPDATE "identity"."role_permissions" AS rp
SET "level" = 'APPROVE'
FROM "identity"."roles" AS r
WHERE rp."role_id" = r."id"
  AND r."code" = 'PRO_GERANT'
  AND r."is_system" = TRUE
  AND rp."feature_key" = 'pro.team'
  AND rp."level" = 'HIDDEN';
