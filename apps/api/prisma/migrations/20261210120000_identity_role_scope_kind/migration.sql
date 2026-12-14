-- Décision n° 59 : chaque rôle du personnel et des livreurs porte le type de périmètre imposé aux comptes
-- qui le portent (le plus large de leurs rôles s'applique). Aucun compte n'est modifié ici.
CREATE TYPE "identity"."RoleScopeKind" AS ENUM ('GLOBAL', 'MULTI_BRANCH', 'SINGLE_BRANCH');

ALTER TABLE "identity"."roles" ADD COLUMN "scope_kind" "identity"."RoleScopeKind";

-- Rôles livrés : catalogue validé par le maître d'ouvrage le 10/12/2026 (public/system-roles.ts)
UPDATE "identity"."roles" SET "scope_kind" = 'GLOBAL', "version" = "version" + 1
WHERE "code" IN ('SUPER_ADMIN', 'CAISSIER_GENERAL', 'FINANCE', 'GESTIONNAIRE_PARC',
  'DIRECTEUR_COMMERCIAL', 'RH', 'SUPERVISEUR_SAV', 'AGENT_SAV');
UPDATE "identity"."roles" SET "scope_kind" = 'MULTI_BRANCH', "version" = "version" + 1
WHERE "code" = 'COMMERCIAL';
UPDATE "identity"."roles" SET "scope_kind" = 'SINGLE_BRANCH', "version" = "version" + 1
WHERE "code" IN ('CHEF_DEPOT', 'MAGASINIER', 'AGENT_DISPATCH', 'CAISSIER_AGENCE',
  'CHAUFFEUR_LINEHAUL', 'LIVREUR');

-- Livreurs (décision n° 58) : toujours une seule agence
UPDATE "identity"."roles" SET "scope_kind" = 'SINGLE_BRANCH', "version" = "version" + 1
WHERE "audience" = 'DRIVER' AND "scope_kind" IS NULL;

-- Autres rôles du personnel (personnalisés) : déduit de leurs titulaires. Un titulaire global donne
-- Global ; sinon un titulaire à plusieurs agences donne Plusieurs agences ; sinon Une seule agence.
UPDATE "identity"."roles" r SET "scope_kind" = (
  CASE
    WHEN EXISTS (
      SELECT 1 FROM "identity"."user_roles" ur
      JOIN "identity"."user_scopes" us ON us."user_id" = ur."user_id"
      WHERE ur."role_id" = r."id" AND us."scope_type" = 'GLOBAL'
    ) THEN 'GLOBAL'
    WHEN EXISTS (
      SELECT 1 FROM "identity"."user_roles" ur
      JOIN "identity"."user_scopes" us ON us."user_id" = ur."user_id"
      WHERE ur."role_id" = r."id" AND us."scope_type" = 'BRANCH'
      GROUP BY ur."user_id" HAVING COUNT(*) > 1
    ) THEN 'MULTI_BRANCH'
    ELSE 'SINGLE_BRANCH'
  END
)::"identity"."RoleScopeKind", "version" = "version" + 1
WHERE r."audience" = 'STAFF' AND r."scope_kind" IS NULL;
