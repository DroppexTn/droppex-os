-- Décision n° 114 : droits `parcels` des rôles marchands livrés (DS-04 §3.1 ligne 3 ; DS-03 §4 et
-- §5). Les lignes existaient à HIDDEN (catalogue chargé avant le module `shipments`) et le seed ne
-- remplace jamais une ligne gardée (décision n° 50) : seules les lignes encore à HIDDEN des rôles
-- livrés sont relevées. PRO_COMPTABLE reste Masqué.
UPDATE "identity"."role_permissions" AS rp
SET "level" = v.level::"identity"."PermissionLevel"
FROM (VALUES
  ('MARCHAND_LITE', 'APPROVE'),
  ('PRO_GERANT', 'APPROVE'),
  ('PRO_CONFIRMATEUR', 'WRITE'),
  ('PRO_MAGASINIER', 'READ'),
  ('PRO_AGENT_SAV', 'READ')
) AS v(code, level)
JOIN "identity"."roles" AS r ON r."code" = v.code AND r."is_system" = TRUE
WHERE rp."role_id" = r."id"
  AND rp."feature_key" = 'parcels'
  AND rp."level" = 'HIDDEN';
