-- Décision n° 120 : droits `labels` (impression des bordereaux) des rôles marchands livrés, d'après
-- DS-04 §3.1 ligne 4 « Impression Bordereaux & Demande Pick-up » : Gérant « Complet », Magasinier
-- « Édition & Scan », Confirmateur et Agent SAV « Lecture seule », Comptable « Masqué ». Le
-- Dropship Lite imprime ses bordereaux (DS-03 §5.1). Les lignes existent à HIDDEN (catalogue chargé
-- avant) et le seed ne remplace jamais une ligne gardée (décision n° 50) : seules les lignes encore
-- à HIDDEN des rôles livrés sont relevées.
UPDATE "identity"."role_permissions" AS rp
SET "level" = v.level::"identity"."PermissionLevel"
FROM (VALUES
  ('MARCHAND_LITE', 'APPROVE'),
  ('PRO_GERANT', 'APPROVE'),
  ('PRO_MAGASINIER', 'WRITE'),
  ('PRO_CONFIRMATEUR', 'READ'),
  ('PRO_AGENT_SAV', 'READ')
) AS v(code, level)
JOIN "identity"."roles" AS r ON r."code" = v.code AND r."is_system" = TRUE
WHERE rp."role_id" = r."id"
  AND rp."feature_key" = 'labels'
  AND rp."level" = 'HIDDEN';
