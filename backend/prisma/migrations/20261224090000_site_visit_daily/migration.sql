-- GOV-05/09: anonymous daily visit totals. Additive only: one new table; no existing table or row changes.
-- Rollback: DROP TABLE "SiteVisitDaily"; the website works without it.
CREATE TABLE IF NOT EXISTS "SiteVisitDaily" (
  "day" DATE NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('total', 'page', 'source', 'country', 'device')),
  "name" TEXT NOT NULL CHECK (char_length("name") BETWEEN 1 AND 60),
  "views" INTEGER NOT NULL DEFAULT 0,
  "visitors" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("day", "kind", "name")
);
ALTER TABLE "SiteVisitDaily" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "SiteVisitDaily" FROM anon, authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    EXECUTE 'GRANT SELECT ON "SiteVisitDaily" TO aea_backup';
    EXECUTE 'DROP POLICY IF EXISTS aea_backup_read_only ON "SiteVisitDaily"';
    EXECUTE 'CREATE POLICY aea_backup_read_only ON "SiteVisitDaily" FOR SELECT TO aea_backup USING (true)';
  END IF;
END $$;
