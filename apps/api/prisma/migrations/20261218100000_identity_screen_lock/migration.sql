-- Verrouillage de l'écran par PIN personnel de 4 chiffres (décision n° 101 ; AV-06, DAT §7 `pin_hash`, `pin_attempts`)

-- AlterTable
ALTER TABLE "identity"."users" ADD COLUMN     "pin_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pin_hash" TEXT,
ADD COLUMN     "screen_lock_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "screen_lock_idle_minutes" SMALLINT;

-- Délais d'inactivité proposés : 5, 15 ou 30 minutes, ou jamais (NULL)
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_screen_lock_idle_minutes_check"
  CHECK ("screen_lock_idle_minutes" IS NULL OR "screen_lock_idle_minutes" IN (5, 15, 30));

-- Un verrouillage activé a toujours un PIN
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_screen_lock_pin_check"
  CHECK (NOT "screen_lock_enabled" OR "pin_hash" IS NOT NULL);
