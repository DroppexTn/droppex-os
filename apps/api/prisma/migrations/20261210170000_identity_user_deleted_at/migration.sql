-- Décision n° 61 : suppression douce d'un compte. Le compte est coupé, son e-mail et son téléphone sont
-- libérés ; la ligne reste pour l'historique (audit).
ALTER TABLE "identity"."users" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);
