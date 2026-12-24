-- GOV-03/05/09: history of a listed business, and its discount coupons. Additive only: two new tables; no existing table or row changes.
-- Rollback: DROP TABLE "BusinessCoupon", "BusinessExtra"; the directory works without them.
CREATE TABLE IF NOT EXISTS "BusinessExtra" (
  "businessId" TEXT PRIMARY KEY REFERENCES "Business"("id") ON DELETE CASCADE,
  "establishedYear" INTEGER CHECK ("establishedYear" BETWEEN 1700 AND 2200),
  "iconUrl" TEXT CHECK (char_length("iconUrl") <= 500),
  "history" TEXT NOT NULL DEFAULT '' CHECK (char_length("history") <= 4000),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "BusinessCoupon" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "businessId" TEXT NOT NULL REFERENCES "Business"("id") ON DELETE CASCADE,
  "code" TEXT NOT NULL UNIQUE CHECK ("code" ~ '^AEA-[A-Z0-9]{6}$'),
  "discount" TEXT NOT NULL CHECK (char_length("discount") BETWEEN 1 AND 30),
  "title" TEXT NOT NULL CHECK (char_length("title") BETWEEN 3 AND 100),
  "terms" TEXT NOT NULL DEFAULT '' CHECK (char_length("terms") <= 500),
  "membersOnly" BOOLEAN NOT NULL DEFAULT true,
  "popup" BOOLEAN NOT NULL DEFAULT false,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "opens" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("endsOn" >= "startsOn")
);
CREATE INDEX IF NOT EXISTS "BusinessCoupon_businessId_idx" ON "BusinessCoupon"("businessId");
ALTER TABLE "BusinessExtra" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BusinessCoupon" ENABLE ROW LEVEL SECURITY;
DO $$ DECLARE t TEXT; BEGIN
  FOREACH t IN ARRAY ARRAY['BusinessExtra', 'BusinessCoupon'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
      EXECUTE format('GRANT SELECT ON %I TO aea_backup', t);
      EXECUTE format('DROP POLICY IF EXISTS aea_backup_read_only ON %I', t);
      EXECUTE format('CREATE POLICY aea_backup_read_only ON %I FOR SELECT TO aea_backup USING (true)', t);
    END IF;
  END LOOP;
END $$;
