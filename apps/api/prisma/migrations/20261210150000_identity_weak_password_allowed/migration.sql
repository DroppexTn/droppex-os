-- Décision n° 60 : un compte peut autoriser les mots de passe faibles (6 caractères minimum, le reste
-- devient un avertissement), réglé par l'administrateur. Faux pour tous les comptes existants.
ALTER TABLE "identity"."users" ADD COLUMN "weak_password_allowed" BOOLEAN NOT NULL DEFAULT false;
