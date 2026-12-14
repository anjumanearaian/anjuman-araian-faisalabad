-- GOV-05/09/11. Disposable synthetic schema only; no provider database or personal records.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'office_schema_fixture' THEN RAISE EXCEPTION 'Disposable office_schema_fixture required'; END IF;
END $$;
-- PostgreSQL roles are cluster-wide; earlier isolated fixtures may create them.
DO $fixture_roles$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN
   RAISE EXCEPTION 'Unexpected privileged fixture role';
 END IF;
END $fixture_roles$;
-- Reproduce provider-style permissive default ACLs inside the rolled-back fixture.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
CREATE TABLE "Matrimonial" (id text PRIMARY KEY);
CREATE TABLE "MatrimonialMatchRequest" (id text PRIMARY KEY);
INSERT INTO "Matrimonial" VALUES ('synthetic-profile');
INSERT INTO "MatrimonialMatchRequest" VALUES ('synthetic-request');
CREATE ROLE aea_office_fixture_unprivileged NOLOGIN;
\ir ../backend/prisma/migrations/20261213235000_private_introductions/migration.sql
\ir ../backend/prisma/migrations/20261214000100_office_evidence/migration.sql
\ir ../backend/prisma/migrations/20261214001000_case_review/migration.sql
DO $$ BEGIN
 IF NOT has_table_privilege('anon','public."MatrimonialCaseReview"','SELECT') THEN RAISE EXCEPTION 'Fixture did not reproduce inherited default grants'; END IF;
END $$;
\ir ../backend/prisma/migrations/20261214111500_office_private_grants/migration.sql

DO $$
DECLARE t text; r text; seq text;
BEGIN
 FOREACH t IN ARRAY ARRAY['FamilyIntroEvent','MatrimonialOfficeEvidence','MatrimonialCaseReview'] LOOP
   IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
     RAISE EXCEPTION 'Expected restricted table missing: %',t;
   END IF;
   IF has_table_privilege('aea_office_fixture_unprivileged',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
     RAISE EXCEPTION 'Unexpected ordinary role access: %',t;
   END IF;
   FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
     IF has_table_privilege(r,format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') OR has_any_column_privilege(r,format('public.%I',t),'SELECT,INSERT,UPDATE,REFERENCES') THEN
       RAISE EXCEPTION 'Provider role retains grants: % / %',r,t;
     END IF;
     IF t IN ('FamilyIntroEvent','MatrimonialCaseReview') THEN
       seq:=pg_get_serial_sequence(format('public.%I',t),'id');
       IF seq IS NULL OR has_sequence_privilege(r,seq,'SELECT,UPDATE,USAGE') THEN
         RAISE EXCEPTION 'Unexpected sequence access: % / %',r,t;
       END IF;
     END IF;
   END LOOP;
   IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass(format('public.%I',t)) AND contype='f' AND confdeltype='r') THEN
     RAISE EXCEPTION 'Expected restrictive foreign key missing: %',t;
   END IF;
 END LOOP;
 IF (SELECT count(*) FROM "Matrimonial")<>1 OR (SELECT count(*) FROM "MatrimonialMatchRequest")<>1 THEN
   RAISE EXCEPTION 'Synthetic preexisting rows changed';
 END IF;
 IF (SELECT "privateIntro" FROM "MatrimonialMatchRequest" WHERE id='synthetic-request') IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Unexpected historical default change';
 END IF;
END $$;
ROLLBACK;
