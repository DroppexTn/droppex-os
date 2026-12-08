-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "geo";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "identity";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "platform";

-- CreateEnum
CREATE TYPE "geo"."BranchKind" AS ENUM ('HUB', 'AGENCY');

-- CreateEnum
CREATE TYPE "geo"."CircuitZone" AS ENUM ('A', 'B', 'C');

-- CreateEnum
CREATE TYPE "identity"."UserAudience" AS ENUM ('STAFF', 'DRIVER', 'MERCHANT', 'OFFICE');

-- CreateEnum
CREATE TYPE "identity"."UserStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "identity"."PermissionLevel" AS ENUM ('HIDDEN', 'READ', 'WRITE', 'APPROVE');

-- CreateEnum
CREATE TYPE "identity"."ScopeType" AS ENUM ('GLOBAL', 'BRANCH', 'ACCOUNT', 'SUB_ACCOUNT', 'WAREHOUSE', 'OFFICE', 'SELF');

-- CreateTable
CREATE TABLE "geo"."governorates" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "governorates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo"."delegations" (
    "id" UUID NOT NULL,
    "governorate_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "center_lat" DECIMAL(9,6),
    "center_lng" DECIMAL(9,6),
    "branch_id" UUID,
    "default_circuit_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo"."localities" (
    "id" UUID NOT NULL,
    "delegation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "postal_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "localities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo"."branches" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "geo"."BranchKind" NOT NULL,
    "address" TEXT,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo"."circuits" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "zone" "geo"."CircuitZone" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "circuits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geo"."circuit_open_days" (
    "id" UUID NOT NULL,
    "circuit_id" UUID NOT NULL,
    "weekday" SMALLINT NOT NULL,

    CONSTRAINT "circuit_open_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."users" (
    "id" UUID NOT NULL,
    "audience" "identity"."UserAudience" NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "status" "identity"."UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "mfa_secret_enc" TEXT,
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "auth_version" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" TIMESTAMPTZ(3),
    "password_changed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."roles" (
    "id" UUID NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "audience" "identity"."UserAudience" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "mfa_required" BOOLEAN NOT NULL DEFAULT false,
    "account_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "feature_key" TEXT NOT NULL,
    "level" "identity"."PermissionLevel" NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."user_scopes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "scope_type" "identity"."ScopeType" NOT NULL,
    "scope_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity"."sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "refresh_hash" TEXT NOT NULL,
    "rotated_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "user_agent" TEXT,
    "ip_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."audit_log" (
    "id" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_user_id" UUID,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip_hash" TEXT,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."settings" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "scope_type" TEXT NOT NULL DEFAULT 'GLOBAL',
    "scope_id" UUID,
    "value" JSONB NOT NULL,
    "effective_from" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changed_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "governorates_code_key" ON "geo"."governorates"("code");

-- CreateIndex
CREATE INDEX "delegations_name_trgm_idx" ON "geo"."delegations" USING GIN ("name" gin_trgm_ops);

-- CreateIndex
CREATE UNIQUE INDEX "delegations_governorate_id_name_key" ON "geo"."delegations"("governorate_id", "name");

-- CreateIndex
CREATE INDEX "localities_postal_code_idx" ON "geo"."localities"("postal_code");

-- CreateIndex
CREATE UNIQUE INDEX "localities_delegation_id_name_key" ON "geo"."localities"("delegation_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "geo"."branches"("code");

-- CreateIndex
CREATE UNIQUE INDEX "circuits_branch_id_code_key" ON "geo"."circuits"("branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "circuit_open_days_circuit_id_weekday_key" ON "geo"."circuit_open_days"("circuit_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "identity"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "identity"."users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "identity"."roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_feature_key_key" ON "identity"."role_permissions"("role_id", "feature_key");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "identity"."user_roles"("user_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_scopes_user_id_scope_type_scope_id_key" ON "identity"."user_scopes"("user_id", "scope_type", "scope_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_hash_key" ON "identity"."sessions"("refresh_hash");

-- CreateIndex
CREATE INDEX "sessions_family_id_idx" ON "identity"."sessions"("family_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "identity"."sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "audit_log_target_type_target_id_at_idx" ON "platform"."audit_log"("target_type", "target_id", "at");

-- CreateIndex
CREATE INDEX "audit_log_actor_user_id_at_idx" ON "platform"."audit_log"("actor_user_id", "at");

-- CreateIndex
CREATE INDEX "settings_key_scope_type_scope_id_effective_from_idx" ON "platform"."settings"("key", "scope_type", "scope_id", "effective_from");

-- AddForeignKey
ALTER TABLE "geo"."delegations" ADD CONSTRAINT "delegations_governorate_id_fkey" FOREIGN KEY ("governorate_id") REFERENCES "geo"."governorates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo"."delegations" ADD CONSTRAINT "delegations_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "geo"."branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo"."delegations" ADD CONSTRAINT "delegations_default_circuit_id_fkey" FOREIGN KEY ("default_circuit_id") REFERENCES "geo"."circuits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo"."localities" ADD CONSTRAINT "localities_delegation_id_fkey" FOREIGN KEY ("delegation_id") REFERENCES "geo"."delegations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo"."circuits" ADD CONSTRAINT "circuits_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "geo"."branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geo"."circuit_open_days" ADD CONSTRAINT "circuit_open_days_circuit_id_fkey" FOREIGN KEY ("circuit_id") REFERENCES "geo"."circuits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "identity"."roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "identity"."roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."user_scopes" ADD CONSTRAINT "user_scopes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Journal d'audit en ajout seulement (DAT §7, §11) : la base refuse toute modification ou suppression de ligne.
CREATE FUNCTION "platform"."audit_log_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'platform.audit_log est en ajout seulement (DAT §11)' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "audit_log_append_only"
BEFORE UPDATE OR DELETE ON "platform"."audit_log"
FOR EACH ROW EXECUTE FUNCTION "platform"."audit_log_append_only"();
