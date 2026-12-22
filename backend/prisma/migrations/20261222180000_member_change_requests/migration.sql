-- GOV-01/03/09/14: after approval a member asks for a change to identity details or documents; the record
-- changes only when the office approves. Additive only: a new table; no existing table or row changes.
CREATE TABLE IF NOT EXISTS "MemberChangeRequest" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "memberId" TEXT NOT NULL REFERENCES "Member"("id") ON DELETE CASCADE,
  "field" TEXT NOT NULL CHECK ("field" IN ('photoUrl', 'cnicFrontUrl', 'cnicBackUrl', 'fullName', 'fatherName', 'cnic', 'dob')),
  "oldValue" TEXT NOT NULL DEFAULT '',
  "newValue" TEXT NOT NULL CHECK (char_length("newValue") BETWEEN 1 AND 1000),
  "reason" TEXT NOT NULL CHECK (char_length("reason") BETWEEN 5 AND 500),
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'approved', 'rejected', 'withdrawn')),
  "reviewNote" TEXT,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "MemberChangeRequest_one_pending_idx" ON "MemberChangeRequest" ("memberId", "field") WHERE "status" = 'pending';
CREATE INDEX IF NOT EXISTS "MemberChangeRequest_status_createdAt_idx" ON "MemberChangeRequest" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "MemberChangeRequest_memberId_idx" ON "MemberChangeRequest" ("memberId");
ALTER TABLE "MemberChangeRequest" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MemberChangeRequest" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "MemberChangeRequest" FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON "MemberChangeRequest" FROM authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    EXECUTE 'GRANT SELECT ON "MemberChangeRequest" TO aea_backup';
    EXECUTE 'DROP POLICY IF EXISTS aea_backup_read_only ON "MemberChangeRequest"';
    EXECUTE 'CREATE POLICY aea_backup_read_only ON "MemberChangeRequest" FOR SELECT TO aea_backup USING (true)';
  END IF;
END $$;
