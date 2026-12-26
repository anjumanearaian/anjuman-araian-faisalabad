-- GOV-03/05/09: "How did you hear about us" totals, boy or girl for each child, and the country of a member.
-- Additive only: one more allowed kind in the anonymous daily totals and new columns. No existing row is changed.
-- Rollback: leave both in place; the older website ignores them.
ALTER TABLE "SiteVisitDaily" DROP CONSTRAINT IF EXISTS "SiteVisitDaily_kind_check",
  ADD CONSTRAINT "SiteVisitDaily_kind_check" CHECK ("kind" IN ('total', 'page', 'source', 'country', 'device', 'heard'));
ALTER TABLE "MemberChild" ADD COLUMN IF NOT EXISTS "gender" TEXT;
-- Already there on the live database; this only helps a new or a test database.
ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "customFields" JSONB NOT NULL DEFAULT '{}'::jsonb;
-- The country a member lives in. Everyone on record today lives in Pakistan; no other value of a record changes.
ALTER TABLE "Member" ADD COLUMN IF NOT EXISTS "country" TEXT NOT NULL DEFAULT 'Pakistan';
-- GOV-04/05: the dollar rate of each day, so an overseas fee can be shown and recorded in rupees at the rate of its own day.
CREATE TABLE IF NOT EXISTS "DollarRateDaily" (
  "day" DATE PRIMARY KEY,
  "rate" DOUBLE PRECISION NOT NULL CHECK ("rate" >= 50 AND "rate" <= 5000),
  "source" TEXT NOT NULL CHECK ("source" IN ('internet', 'office')),
  "setBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "DollarRateDaily" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON "DollarRateDaily" FROM anon, authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    GRANT SELECT ON "DollarRateDaily" TO aea_backup;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'DollarRateDaily' AND policyname = 'aea_backup_read_only') THEN
      CREATE POLICY aea_backup_read_only ON "DollarRateDaily" FOR SELECT TO aea_backup USING (true);
    END IF;
  END IF;
END $$;
