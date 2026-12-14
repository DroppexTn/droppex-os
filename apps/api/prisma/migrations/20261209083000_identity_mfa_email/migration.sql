-- Décision n° 48 : double authentification par code envoyé par e-mail à la place du TOTP.
-- Le secret TOTP et l'état d'enrôlement ne servent plus ; les codes vivent dans Redis le temps du défi.

-- AlterTable
ALTER TABLE "identity"."users" DROP COLUMN "mfa_enabled",
DROP COLUMN "mfa_secret_enc";
