-- GOV-03/09/14: member services directory. Additive only: a new table; no existing table or row changes.
-- An approved member lists a service; the office reviews it before it is public. Removal is a status, not a delete.
CREATE TABLE IF NOT EXISTS "ServiceListing" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "memberId" TEXT NOT NULL REFERENCES "Member"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL CHECK (char_length("title") BETWEEN 3 AND 120),
  "category" TEXT NOT NULL CHECK (char_length("category") BETWEEN 2 AND 80),
  "city" TEXT NOT NULL CHECK (char_length("city") BETWEEN 2 AND 100),
  "area" TEXT NOT NULL DEFAULT '' CHECK (char_length("area") <= 150),
  "description" TEXT NOT NULL CHECK (char_length("description") BETWEEN 10 AND 1000),
  "phone" TEXT NOT NULL CHECK (char_length("phone") BETWEEN 10 AND 20),
  "whatsapp" TEXT NOT NULL DEFAULT '' CHECK (char_length("whatsapp") <= 20),
  "memberOffer" TEXT NOT NULL DEFAULT '' CHECK (char_length("memberOffer") <= 300),
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'approved', 'rejected', 'removed')),
  "reviewNote" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ServiceListing_status_createdAt_idx" ON "ServiceListing" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ServiceListing_memberId_idx" ON "ServiceListing" ("memberId");
ALTER TABLE "ServiceListing" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "ServiceListing" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "ServiceListing" FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON "ServiceListing" FROM authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    EXECUTE 'GRANT SELECT ON "ServiceListing" TO aea_backup';
    EXECUTE 'DROP POLICY IF EXISTS aea_backup_read_only ON "ServiceListing"';
    EXECUTE 'CREATE POLICY aea_backup_read_only ON "ServiceListing" FOR SELECT TO aea_backup USING (true)';
  END IF;
END $$;
