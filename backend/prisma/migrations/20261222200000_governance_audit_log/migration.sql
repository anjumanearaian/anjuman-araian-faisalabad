-- GOV-05/12, I68-05. "GovernanceAuditLog" exists in production but had no migration in this repository,
-- so a database rebuilt from the repository had no governance audit. Same columns as production.
-- Additive and idempotent: it changes no row, and on production the table is already there.
CREATE TABLE IF NOT EXISTS "GovernanceAuditLog" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "module" TEXT NOT NULL,
  "recordId" TEXT,
  "action" TEXT NOT NULL,
  "actorAdminId" TEXT,
  "actorName" TEXT,
  "actorRole" TEXT,
  "overrideUsed" BOOLEAN NOT NULL DEFAULT false,
  "overrideReason" TEXT,
  "beforeData" JSONB,
  "afterData" JSONB,
  "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Server-only table: no Supabase Data API access.
ALTER TABLE "GovernanceAuditLog" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON "GovernanceAuditLog" FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON "GovernanceAuditLog" FROM authenticated'; END IF;
END $$;
