-- Clés anti-doublon des requêtes Idempotency-Key (DAT §6 étape 4, §7, §8, §12)

-- CreateEnum
CREATE TYPE "platform"."IdempotencyStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "platform"."idempotency_keys" (
    "scope" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" "platform"."IdempotencyStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "locked_at" TIMESTAMPTZ(3) NOT NULL,
    "response_status" INTEGER,
    "response_body_enc" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("scope","key")
);

-- CreateIndex
CREATE INDEX "idempotency_keys_created_at_idx" ON "platform"."idempotency_keys"("created_at");
