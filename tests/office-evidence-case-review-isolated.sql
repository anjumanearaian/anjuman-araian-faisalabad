-- GOV-05/09/11. Disposable synthetic schema only; no provider database or personal records.
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE "Matrimonial" (id text PRIMARY KEY);
CREATE TABLE "MatrimonialMatchRequest" (id text PRIMARY KEY);
INSERT INTO "Matrimonial" VALUES ('synthetic-profile');
INSERT INTO "MatrimonialMatchRequest" VALUES ('synthetic-request');
CREATE ROLE aea_office_fixture_unprivileged NOLOGIN;
\ir ../backend/prisma/migrations/20261213235000_private_introductions/migration.sql
\ir ../backend/prisma/migrations/20261214000100_office_evidence/migration.sql
\ir ../backend/prisma/migrations/20261214001000_case_review/migration.sql
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['FamilyIntroEvent','MatrimonialOfficeEvidence','MatrimonialCaseReview'] LOOP
   IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
     RAISE EXCEPTION 'Expected restricted table missing: %',t;
   END IF;
   IF has_table_privilege('aea_office_fixture_unprivileged',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
     RAISE EXCEPTION 'Unexpected ordinary role access: %',t;
   END IF;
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
