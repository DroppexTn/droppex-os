-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "shipments";

-- CreateEnum
CREATE TYPE "shipments"."ParcelState" AS ENUM ('EXCR', 'END', 'RAM', 'EDEP', 'TRNS', 'RDEP', 'ENCR', 'TNT1', 'TNT2', 'LIVR', 'ENCS', 'PAYE', 'PRTR', 'RTRN', 'REX', 'ANNL', 'PERDU', 'LITIGE_LIVREUR');

-- CreateEnum
CREATE TYPE "shipments"."ParcelSize" AS ENUM ('P', 'M', 'G', 'TG');

-- CreateEnum
CREATE TYPE "shipments"."ParcelServiceKind" AS ENUM ('DELIVERY', 'DELIVERY_EXCHANGE', 'PICKUP_RETURN');

-- CreateEnum
CREATE TYPE "shipments"."ParcelTimeSlot" AS ENUM ('MORNING', 'AFTERNOON');

-- CreateEnum
CREATE TYPE "shipments"."ParcelDeliveryMode" AS ENUM ('HOME', 'OFFICE');

-- CreateEnum
CREATE TYPE "shipments"."ExchangeStatus" AS ENUM ('PENDING', 'COLLECTED', 'AT_DEPOT', 'RETURN_TRANSIT', 'RECEIVED');

-- CreateEnum
CREATE TYPE "shipments"."ParcelEventType" AS ENUM ('CREATED', 'UPDATED', 'DELETED');

-- CreateTable
CREATE TABLE "shipments"."parcels" (
    "id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "account_id" UUID NOT NULL,
    "sub_account_id" UUID,
    "recipient_name" TEXT NOT NULL,
    "phone1" TEXT NOT NULL,
    "phone2" TEXT,
    "governorate_id" UUID NOT NULL,
    "delegation_id" UUID NOT NULL,
    "address_note" TEXT NOT NULL,
    "cod_millimes" BIGINT NOT NULL,
    "delivery_fee_millimes" BIGINT NOT NULL,
    "insurance" BOOLEAN NOT NULL DEFAULT false,
    "insurance_fee_millimes" BIGINT,
    "size_declared" "shipments"."ParcelSize" NOT NULL,
    "service" "shipments"."ParcelServiceKind" NOT NULL,
    "cartons_count" INTEGER NOT NULL,
    "goods_type_id" UUID NOT NULL,
    "remark" TEXT,
    "order_id" TEXT,
    "opening_allowed" BOOLEAN,
    "fragile" BOOLEAN NOT NULL DEFAULT false,
    "time_slot" "shipments"."ParcelTimeSlot",
    "delivery_mode" "shipments"."ParcelDeliveryMode" NOT NULL DEFAULT 'HOME',
    "state" "shipments"."ParcelState" NOT NULL DEFAULT 'EXCR',
    "state_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "origin_branch_id" UUID,
    "dest_branch_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "parcels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments"."cartons" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "index" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "ref" TEXT NOT NULL,

    CONSTRAINT "cartons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments"."exchange_items" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "ref" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "shipments"."ExchangeStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "exchange_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments"."parcel_events" (
    "id" UUID NOT NULL,
    "parcel_id" UUID NOT NULL,
    "from_state" "shipments"."ParcelState",
    "to_state" "shipments"."ParcelState" NOT NULL,
    "event_type" "shipments"."ParcelEventType" NOT NULL,
    "reason" TEXT,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "data" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "user_id" UUID,
    "branch_id" UUID,

    CONSTRAINT "parcel_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments"."goods_types" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name_fr" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "sort" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "goods_types_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "parcels_ref_key" ON "shipments"."parcels"("ref");

-- CreateIndex
CREATE INDEX "parcels_account_id_state_created_at_idx" ON "shipments"."parcels"("account_id", "state", "created_at");

-- CreateIndex
CREATE INDEX "parcels_account_id_phone1_idx" ON "shipments"."parcels"("account_id", "phone1");

-- CreateIndex
CREATE INDEX "parcels_dest_branch_id_state_updated_at_idx" ON "shipments"."parcels"("dest_branch_id", "state", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "cartons_ref_key" ON "shipments"."cartons"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "cartons_parcel_id_index_key" ON "shipments"."cartons"("parcel_id", "index");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_items_ref_key" ON "shipments"."exchange_items"("ref");

-- CreateIndex
CREATE INDEX "exchange_items_parcel_id_idx" ON "shipments"."exchange_items"("parcel_id");

-- CreateIndex
CREATE INDEX "parcel_events_parcel_id_occurred_at_idx" ON "shipments"."parcel_events"("parcel_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "goods_types_code_key" ON "shipments"."goods_types"("code");

-- AddForeignKey
ALTER TABLE "shipments"."parcels" ADD CONSTRAINT "parcels_goods_type_id_fkey" FOREIGN KEY ("goods_type_id") REFERENCES "shipments"."goods_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments"."cartons" ADD CONSTRAINT "cartons_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "shipments"."parcels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments"."exchange_items" ADD CONSTRAINT "exchange_items_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "shipments"."parcels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments"."parcel_events" ADD CONSTRAINT "parcel_events_parcel_id_fkey" FOREIGN KEY ("parcel_id") REFERENCES "shipments"."parcels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Garde-fous d'exécution (DAT §7 « DT ») : COD positif ou nul, cartons de 1 à 10 (DS-03 §4.2)
ALTER TABLE "shipments"."parcels"
  ADD CONSTRAINT "parcels_cod_check" CHECK ("cod_millimes" >= 0),
  ADD CONSTRAINT "parcels_cartons_check" CHECK ("cartons_count" BETWEEN 1 AND 10),
  ADD CONSTRAINT "parcels_fees_check" CHECK (
    "delivery_fee_millimes" >= 0 AND ("insurance_fee_millimes" IS NULL OR "insurance_fee_millimes" >= 0)
  );

-- Journal du colis en ajout seulement (DAT §7, §11, règle d'or n° 1) : la base refuse toute
-- modification ou suppression de ligne, comme platform.audit_log.
CREATE FUNCTION "shipments"."parcel_events_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'shipments.parcel_events est en ajout seulement (DAT §7)' USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "parcel_events_append_only"
BEFORE UPDATE OR DELETE ON "shipments"."parcel_events"
FOR EACH ROW EXECUTE FUNCTION "shipments"."parcel_events_append_only"();
