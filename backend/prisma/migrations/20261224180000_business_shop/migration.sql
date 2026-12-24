-- GOV-03/05/09: things a directory business sells, who manages the business online, and the social media work given to it.
-- Additive only: six new tables; no existing table or row changes. Rollback: DROP TABLE "ShopMessage", "BusinessReach", "BusinessPromotion", "ShopItem", "BazaarSeller", "BusinessAccount"; the directory works without them.
CREATE TABLE IF NOT EXISTS "BusinessAccount" (
  "businessId" TEXT PRIMARY KEY REFERENCES "Business"("id") ON DELETE CASCADE,
  "memberId" TEXT REFERENCES "Member"("id") ON DELETE SET NULL,
  "email" TEXT CHECK (char_length("email") <= 200),
  "startsOn" DATE,
  "endsOn" DATE,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("endsOn" IS NULL OR "startsOn" IS NULL OR "endsOn" >= "startsOn")
);
CREATE INDEX IF NOT EXISTS "BusinessAccount_memberId_idx" ON "BusinessAccount"("memberId");
CREATE INDEX IF NOT EXISTS "BusinessAccount_email_idx" ON "BusinessAccount"(lower("email"));
-- A person who sells in the Araian Bazaar without a listed company. Approved members list free; "endsOn" is the last day of a paid listing.
CREATE TABLE IF NOT EXISTS "BazaarSeller" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "memberId" TEXT UNIQUE REFERENCES "Member"("id") ON DELETE SET NULL,
  "email" TEXT CHECK (char_length("email") <= 200),
  "name" TEXT NOT NULL CHECK (char_length("name") BETWEEN 2 AND 100),
  "phone" TEXT NOT NULL CHECK (char_length("phone") <= 20),
  "whatsapp" TEXT NOT NULL DEFAULT '' CHECK (char_length("whatsapp") <= 20),
  "city" TEXT NOT NULL CHECK (char_length("city") BETWEEN 2 AND 100),
  "endsOn" DATE,
  "blocked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "BazaarSeller_email_key" ON "BazaarSeller"(lower("email"));
CREATE TABLE IF NOT EXISTS "ShopItem" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "businessId" TEXT REFERENCES "Business"("id") ON DELETE CASCADE,
  "sellerId" TEXT REFERENCES "BazaarSeller"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL CHECK (char_length("title") BETWEEN 3 AND 100),
  "section" TEXT NOT NULL CHECK (char_length("section") BETWEEN 2 AND 40),
  "price" BIGINT CHECK ("price" > 0),
  "priceNote" TEXT NOT NULL DEFAULT '' CHECK (char_length("priceNote") <= 60),
  "condition" TEXT NOT NULL DEFAULT '' CHECK ("condition" IN ('', 'new', 'used')),
  "description" TEXT NOT NULL DEFAULT '' CHECK (char_length("description") <= 3000),
  "details" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "photos" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'approved', 'rejected', 'removed')),
  "sold" BOOLEAN NOT NULL DEFAULT false,
  "reviewNote" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "opens" INTEGER NOT NULL DEFAULT 0,
  "contacts" INTEGER NOT NULL DEFAULT 0,
  "endsOn" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (num_nonnulls("businessId", "sellerId") = 1)
);
CREATE INDEX IF NOT EXISTS "ShopItem_sellerId_idx" ON "ShopItem"("sellerId");
-- What a buyer wrote to the seller. Only the seller reads it.
CREATE TABLE IF NOT EXISTS "ShopMessage" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "itemId" TEXT NOT NULL REFERENCES "ShopItem"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL CHECK (char_length("name") BETWEEN 2 AND 80),
  "phone" TEXT NOT NULL CHECK (char_length("phone") <= 20),
  "message" TEXT NOT NULL CHECK (char_length("message") BETWEEN 2 AND 600),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ShopMessage_itemId_createdAt_idx" ON "ShopMessage"("itemId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "ShopItem_businessId_idx" ON "ShopItem"("businessId");
CREATE INDEX IF NOT EXISTS "ShopItem_status_createdAt_idx" ON "ShopItem"("status", "createdAt" DESC);
CREATE TABLE IF NOT EXISTS "BusinessPromotion" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL CHECK (char_length("kind") BETWEEN 2 AND 60),
  "title" TEXT NOT NULL DEFAULT '' CHECK (char_length("title") <= 120),
  "link" TEXT NOT NULL DEFAULT '' CHECK (char_length("link") <= 500),
  "doneOn" DATE NOT NULL,
  "removed" BOOLEAN NOT NULL DEFAULT false,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "BusinessPromotion_businessId_idx" ON "BusinessPromotion"("businessId", "doneOn");
-- Daily totals only: how often a business page was opened and how often people pressed Call, WhatsApp or Website. No person is recorded.
CREATE TABLE IF NOT EXISTS "BusinessReach" (
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE CASCADE,
  "day" DATE NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('page', 'call', 'whatsapp', 'website')),
  "times" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("businessId", "day", "kind")
);
ALTER TABLE "BazaarSeller" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShopMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BusinessReach" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BusinessAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShopItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BusinessPromotion" ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['BusinessAccount', 'ShopItem', 'BusinessPromotion', 'BusinessReach', 'BazaarSeller', 'ShopMessage'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
      EXECUTE format('GRANT SELECT ON %I TO aea_backup', t);
      EXECUTE format('DROP POLICY IF EXISTS aea_backup_read_only ON %I', t);
      EXECUTE format('CREATE POLICY aea_backup_read_only ON %I FOR SELECT TO aea_backup USING (true)', t);
    END IF;
  END LOOP;
END $$;
