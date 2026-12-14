-- Délégations alignées sur les SFD (décision n° 65) : une délégation n'est rattachée à une agence
-- que par son circuit principal (DS-08 §5.1), et n'a plus de délai propre : le délai vient de la
-- zone A/B/C du circuit et de ses jours de passage (DS-02 §2.1).
ALTER TABLE "geo"."delegations" DROP CONSTRAINT "delegations_branch_id_fkey";
ALTER TABLE "geo"."delegations"
  DROP COLUMN "branch_id",
  DROP COLUMN "delivery_delay_kind",
  DROP COLUMN "delivery_min_hours",
  DROP COLUMN "delivery_max_hours",
  DROP COLUMN "deliveries_per_week",
  DROP COLUMN "delivery_delay_label";
DROP TYPE "geo"."DeliveryDelayKind";

-- Délégations d'un circuit (fiche du circuit, rattachement)
CREATE INDEX "delegations_default_circuit_id_idx" ON "geo"."delegations"("default_circuit_id");
