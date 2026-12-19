-- Bordereaux PDF (décisions n° 117 à 120 ; DS-03 §5.1, DS-04 §5 ; DAT §4, §8 `POST /labels`, §9).
-- Lots de bordereaux préparés par le worker lourd ; suivi « imprimé » sur le colis (décision n° 119,
-- écart au DAT §7).

-- CreateEnum
CREATE TYPE "shipments"."LabelFormat" AS ENUM ('A4', 'A4_ECO_2', 'A4_ECO_4');

-- CreateEnum
CREATE TYPE "shipments"."LabelBatchStatus" AS ENUM ('PENDING', 'READY', 'FAILED');

-- AlterEnum
ALTER TYPE "platform"."FilePurpose" ADD VALUE 'PARCEL_LABELS';

-- AlterTable
ALTER TABLE "shipments"."parcels" ADD COLUMN     "label_print_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "label_printed_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "shipments"."label_batches" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "requested_by" UUID NOT NULL,
    "format" "shipments"."LabelFormat" NOT NULL,
    "parcel_ids" UUID[],
    "label_count" INTEGER NOT NULL,
    "status" "shipments"."LabelBatchStatus" NOT NULL DEFAULT 'PENDING',
    "file_id" UUID,
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "label_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "label_batches_file_id_key" ON "shipments"."label_batches"("file_id");

-- CreateIndex
CREATE INDEX "label_batches_account_id_created_at_idx" ON "shipments"."label_batches"("account_id", "created_at");

-- Contrôles : nombre d'impressions positif, lot non vide, PDF présent si et seulement si prêt
ALTER TABLE "shipments"."parcels" ADD CONSTRAINT "parcels_label_print_count_check" CHECK ("label_print_count" >= 0);
ALTER TABLE "shipments"."label_batches" ALTER COLUMN "parcel_ids" SET NOT NULL;
ALTER TABLE "shipments"."label_batches" ADD CONSTRAINT "label_batches_parcels_check" CHECK (cardinality("parcel_ids") >= 1 AND "label_count" >= 1);
ALTER TABLE "shipments"."label_batches" ADD CONSTRAINT "label_batches_file_check" CHECK (("status" = 'READY') = ("file_id" IS NOT NULL));
