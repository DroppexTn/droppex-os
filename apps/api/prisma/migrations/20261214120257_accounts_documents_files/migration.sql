-- Décisions n° 88 et 89 (choix du maître d'ouvrage du 14/12/2026) : images des pièces légales du compte
-- client (CIN, patente / RNE) et métadonnées des fichiers du stockage S3 (DAT §7 `files`).

-- CreateEnum
CREATE TYPE "accounts"."AccountDocumentKind" AS ENUM ('CIN', 'PATENTE_RNE');

-- CreateEnum
CREATE TYPE "platform"."FilePurpose" AS ENUM ('ACCOUNT_DOCUMENT');

-- CreateTable
CREATE TABLE "accounts"."account_documents" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "kind" "accounts"."AccountDocumentKind" NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "account_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform"."files" (
    "id" UUID NOT NULL,
    "bucket" TEXT NOT NULL,
    "object_key" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "purpose" "platform"."FilePurpose" NOT NULL,
    "linked_type" TEXT,
    "linked_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_documents_file_id_key" ON "accounts"."account_documents"("file_id");

-- CreateIndex
CREATE INDEX "account_documents_account_id_idx" ON "accounts"."account_documents"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "files_object_key_key" ON "platform"."files"("object_key");

-- CreateIndex
CREATE INDEX "files_linked_type_linked_id_idx" ON "platform"."files"("linked_type", "linked_id");

-- CreateIndex
CREATE INDEX "files_created_at_idx" ON "platform"."files"("created_at");

-- AddForeignKey
ALTER TABLE "accounts"."account_documents" ADD CONSTRAINT "account_documents_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"."accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Taille positive, empreinte SHA-256 en hexadécimal (64 caractères)
ALTER TABLE "platform"."files" ADD CONSTRAINT "files_size_check" CHECK ("size" > 0);
ALTER TABLE "platform"."files" ADD CONSTRAINT "files_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$');
