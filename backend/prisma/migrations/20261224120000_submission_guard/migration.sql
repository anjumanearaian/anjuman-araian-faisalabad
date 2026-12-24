-- GOV-05/09: remembers for a short time that a form was sent, so a second press does not save it twice. One new table with no personal data.
-- Rollback: DROP TABLE "SubmissionGuard"; forms work without it.
CREATE TABLE IF NOT EXISTS "SubmissionGuard" (
  "key" TEXT PRIMARY KEY CHECK (char_length("key") = 64),
  "at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "SubmissionGuard_at_idx" ON "SubmissionGuard"("at");
ALTER TABLE "SubmissionGuard" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "SubmissionGuard" FROM anon, authenticated'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aea_backup') THEN
    EXECUTE 'GRANT SELECT ON "SubmissionGuard" TO aea_backup';
    EXECUTE 'DROP POLICY IF EXISTS aea_backup_read_only ON "SubmissionGuard"';
    EXECUTE 'CREATE POLICY aea_backup_read_only ON "SubmissionGuard" FOR SELECT TO aea_backup USING (true)';
  END IF;
END $$;
