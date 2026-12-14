-- Décision n° 83 révisée (choix du maître d'ouvrage du 14/12/2026) : les quatre liens fixes
-- (Facebook, Instagram, TikTok, site web) deviennent une liste libre, tableau JSON de
-- { network, url }, vide par défaut. Table encore vide : aucune donnée à reprendre.

-- AlterTable
ALTER TABLE "accounts"."accounts" DROP COLUMN "facebook_url",
DROP COLUMN "instagram_url",
DROP COLUMN "tiktok_url",
DROP COLUMN "website_url",
ADD COLUMN     "social_links" JSONB NOT NULL DEFAULT '[]';

-- Toujours un tableau (le format de chaque lien est validé par Zod côté serveur)
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_social_links_check"
    CHECK (jsonb_typeof("social_links") = 'array');
