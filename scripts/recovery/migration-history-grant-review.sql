-- REVIEW ONLY: AEA-BK-02, GOV-01/05/09/11/12. Not applied. Requires separate owner approval.
-- Gap found 2026-12-21 (read-only check): role aea_backup has no USAGE on schema
-- supabase_migrations, so migration history (36 rows) cannot be archived. backup.mjs now
-- fails closed until this read-only grant exists. Run as the database owner only.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='aea_backup'
      AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication))
  THEN RAISE EXCEPTION 'aea_backup baseline mismatch'; END IF;
END $$;
GRANT USAGE ON SCHEMA supabase_migrations TO aea_backup;
GRANT SELECT ON supabase_migrations.schema_migrations TO aea_backup;
-- Verify: both must be true, and no write privilege may exist.
SELECT has_table_privilege('aea_backup','supabase_migrations.schema_migrations','SELECT') AS can_read,
       has_table_privilege('aea_backup','supabase_migrations.schema_migrations','INSERT,UPDATE,DELETE') AS can_write;
COMMIT;
-- Rollback: REVOKE SELECT ON supabase_migrations.schema_migrations FROM aea_backup;
--           REVOKE USAGE ON SCHEMA supabase_migrations FROM aea_backup;
