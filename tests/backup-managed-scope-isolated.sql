-- AEA-BK-01, GOV-01/05/09/11/12: disposable PostgreSQL only.
-- Exercises the unchanged, review-only managed-scope SQL; no credentials or real records.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE aea_backup NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
CREATE SCHEMA auth AUTHORIZATION postgres;
CREATE SCHEMA storage AUTHORIZATION postgres;
CREATE TABLE auth.users (id integer PRIMARY KEY);
CREATE TABLE storage.buckets (id integer PRIMARY KEY);
CREATE TABLE storage.objects (id integer PRIMARY KEY);
ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
\ir ../scripts/recovery/managed-scope-review.sql
DO $$ BEGIN
  IF NOT has_schema_privilege('aea_backup','aea_recovery','USAGE')
    OR NOT has_table_privilege('aea_backup','aea_recovery.managed_scope','SELECT')
    OR has_schema_privilege('aea_backup','aea_recovery','CREATE')
    OR has_table_privilege('aea_backup','aea_recovery.managed_scope','INSERT,UPDATE,DELETE,TRUNCATE')
    OR has_table_privilege('aea_backup','auth.users','SELECT')
    OR has_table_privilege('aea_backup','storage.buckets','SELECT')
    OR has_table_privilege('aea_backup','storage.objects','SELECT')
  THEN RAISE EXCEPTION 'Backup reader privileges mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) r(role_name)
    WHERE has_schema_privilege(r.role_name,'aea_recovery','USAGE')
       OR has_schema_privilege(r.role_name,'aea_recovery','CREATE')
       OR has_table_privilege(r.role_name,'aea_recovery.managed_scope','SELECT'))
  THEN RAISE EXCEPTION 'Application role can access protected counts'; END IF;
END $$;
SET ROLE aea_backup;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM aea_recovery.managed_scope
    WHERE auth_users=0 AND storage_buckets=0 AND storage_objects=0)
  THEN RAISE EXCEPTION 'Empty scope counts incorrect'; END IF;
  BEGIN
    PERFORM 1 FROM auth.users;
    RAISE EXCEPTION 'Backup reader accessed managed source';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
INSERT INTO auth.users VALUES (1);
INSERT INTO storage.buckets VALUES (1),(2);
INSERT INTO storage.objects VALUES (1),(2),(3);
SET ROLE aea_backup;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM aea_recovery.managed_scope
    WHERE auth_users=1 AND storage_buckets=2 AND storage_objects=3)
  THEN RAISE EXCEPTION 'Nonempty managed scope not visible to guard'; END IF;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM aea_recovery.managed_scope;
    RAISE EXCEPTION 'Anonymous role could access the view';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM aea_recovery.managed_scope;
    RAISE EXCEPTION 'Authenticated role could access the view';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SET ROLE service_role;
DO $$ BEGIN
  BEGIN
    PERFORM 1 FROM aea_recovery.managed_scope;
    RAISE EXCEPTION 'Service role could access the view';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT 'PASS: managed scope aggregate-only backup role and application-role denial' AS evidence;
