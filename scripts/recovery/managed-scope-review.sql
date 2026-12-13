-- REVIEW ONLY: AEA-BK-01, GOV-01/05/09/11/12.
-- Not a production migration; independently rehearse and obtain separate approval.
-- Run only as the trusted Supabase database owner who can count all managed rows.
-- Confirm the schema is not exposed through any Data API before approval.
BEGIN;
DO $$ BEGIN
  IF current_user <> 'postgres' OR NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolbypassrls
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname='aea_backup'
      AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)
  ) THEN RAISE EXCEPTION 'Role baseline mismatch'; END IF;
END $$;
CREATE SCHEMA aea_recovery AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA aea_recovery FROM PUBLIC, anon, authenticated, service_role;
CREATE VIEW aea_recovery.managed_scope
WITH (security_barrier=true, security_invoker=false)
AS SELECT
  (SELECT count(*) FROM auth.users) AS auth_users,
  (SELECT count(*) FROM storage.buckets) AS storage_buckets,
  (SELECT count(*) FROM storage.objects) AS storage_objects;
REVOKE ALL ON aea_recovery.managed_scope FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA aea_recovery TO aea_backup;
GRANT SELECT ON aea_recovery.managed_scope TO aea_backup;
-- Test under the backup role on an isolated project: only three counts, no source table SELECT,
-- no DML, no schema CREATE, and no access for anon/authenticated/service_role.
COMMIT;
-- Reviewed rollback, only after confirming no other objects or consumers:
-- DROP VIEW aea_recovery.managed_scope;
-- DROP SCHEMA aea_recovery;
