-- Décision n° 67 : toute suppression d'un objet métier est douce. Un rôle supprimé garde sa ligne et ses
-- droits (historique, audit) ; il n'apparaît plus et ne peut plus être attribué, son nom est libéré.
ALTER TABLE "identity"."roles" ADD COLUMN "deleted_at" TIMESTAMPTZ(3);
