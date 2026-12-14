-- RIB du compte client, numéro et pièce jointe (décision n° 91)

-- AlterEnum
ALTER TYPE "accounts"."AccountDocumentKind" ADD VALUE 'RIB';

-- Format du RIB en défense : 20 chiffres (la clé est vérifiée par le serveur)
ALTER TABLE "accounts"."accounts" ADD CONSTRAINT "accounts_rib_format_check"
  CHECK ("rib" IS NULL OR "rib" ~ '^[0-9]{20}$');
