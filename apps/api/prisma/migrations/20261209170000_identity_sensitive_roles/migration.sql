-- Décision n° 56 : Caissier général (siège) et Directeur Commercial deviennent des rôles sensibles
-- (2FA proposée à la création de leurs comptes). La 2FA des comptes existants ne change pas
-- (décision n° 55). Le seed ne crée que les rôles absents : les bases existantes sont mises à jour ici.
UPDATE "identity"."roles"
SET "mfa_required" = true, "version" = "version" + 1
WHERE "code" IN ('CAISSIER_GENERAL', 'DIRECTEUR_COMMERCIAL') AND NOT "mfa_required";
