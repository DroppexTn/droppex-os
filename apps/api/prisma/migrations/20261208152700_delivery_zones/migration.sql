-- CreateEnum
CREATE TYPE "geo"."DeliveryDelayKind" AS ENUM ('HOURS', 'WEEKLY', 'OUT_OF_ZONE', 'UNDEFINED');

-- AlterTable
ALTER TABLE "geo"."delegations" ADD COLUMN     "archived_at" TIMESTAMPTZ(3),
ADD COLUMN     "deliveries_per_week" DECIMAL(4,2),
ADD COLUMN     "delivery_delay_kind" "geo"."DeliveryDelayKind" NOT NULL DEFAULT 'UNDEFINED',
ADD COLUMN     "delivery_delay_label" TEXT,
ADD COLUMN     "delivery_max_hours" INTEGER,
ADD COLUMN     "delivery_min_hours" INTEGER;
