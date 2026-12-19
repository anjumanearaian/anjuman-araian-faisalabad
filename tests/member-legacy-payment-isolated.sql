-- Disposable CI fixture ONLY. GOV-04/05/09/11.
BEGIN;
CREATE TABLE public."Member" (id text PRIMARY KEY,status text NOT NULL,"isArchived" boolean DEFAULT false,"paymentStatus" text NOT NULL,"paymentProofUrl" text);
CREATE TABLE public."Admin" (id text PRIMARY KEY,role text NOT NULL);
CREATE TABLE public."MemberAuditLog" ("memberId" text,action text,"actorAdminId" text,"actorRole" text,reason text);
CREATE TABLE public."PaymentSubmission" ("sourceType" text,"sourceRecordId" text,status text);
CREATE TABLE public."Business" (id text PRIMARY KEY,"paymentStatus" text);
CREATE TABLE public."Matrimonial" (id text PRIMARY KEY,"paymentStatus" text);
\ir ../backend/prisma/migrations/20261214013000_member_legacy_recorded/migration.sql
CREATE TRIGGER fixture_member BEFORE UPDATE OF "paymentStatus" ON "Member" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission();
CREATE TRIGGER fixture_business BEFORE UPDATE OF "paymentStatus" ON "Business" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission();
CREATE TRIGGER fixture_matrimonial BEFORE UPDATE OF "paymentStatus" ON "Matrimonial" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission();
INSERT INTO "Admin" VALUES ('super','super_admin'),('former','member');
INSERT INTO "Member"(id,status,"paymentStatus","paymentProofUrl") VALUES
('ok','approved','pending',null),('no-audit','approved','pending',null),('wrong-role','approved','pending',null),
('submitted','approved','submitted',null),('proof','approved','pending','existing-proof'),('online','approved','pending',null),('unapproved','pending','pending',null),('archived','approved','pending',null),('verified','approved','verified',null);
UPDATE "Member" SET "isArchived"=true WHERE id='archived';
INSERT INTO "PaymentSubmission" VALUES ('membership','online','pending');
INSERT INTO "Business" VALUES ('b','pending');
INSERT INTO "Matrimonial" VALUES ('m','pending');
INSERT INTO "MemberAuditLog" SELECT id,'historical_payment_recorded','super','super_admin','paper register verified' FROM "Member" WHERE id NOT IN ('no-audit','wrong-role');
INSERT INTO "MemberAuditLog" VALUES ('wrong-role','historical_payment_recorded','former','super_admin','paper register verified');
UPDATE "Member" SET "paymentStatus"='recorded' WHERE id='ok';
DO $test$
DECLARE target text;
BEGIN
  IF (SELECT "paymentStatus" FROM "Member" WHERE id='ok') <> 'recorded' THEN RAISE EXCEPTION 'authorized historical update failed'; END IF;
  FOREACH target IN ARRAY ARRAY['no-audit','wrong-role','submitted','proof','online','unapproved','archived','verified'] LOOP
    BEGIN
      UPDATE "Member" SET "paymentStatus"='recorded' WHERE id=target;
      RAISE EXCEPTION 'unexpected historical update accepted: %',target USING ERRCODE='XX000';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM NOT LIKE 'Use the authorized historical membership payment action.%' THEN RAISE; END IF;
    END;
  END LOOP;
  BEGIN
    UPDATE "Member" SET "paymentStatus"='verified' WHERE id='ok';
    RAISE EXCEPTION 'historical status bypassed verification' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    IF SQLERRM NOT LIKE 'Final payment verification requires Finance approval%' THEN RAISE; END IF;
  END;
  UPDATE "Business" SET "paymentStatus"='received' WHERE id='b';
  BEGIN
    UPDATE "Business" SET "paymentStatus"='verified' WHERE id='b';
    RAISE EXCEPTION 'business bypass' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
  BEGIN
    UPDATE "Matrimonial" SET "paymentStatus"='recorded' WHERE id='m';
    RAISE EXCEPTION 'matrimonial bypass' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL; END;
END
$test$;
-- Original migration behavior was verified above. Apply its successor to the same fixture.
\ir ../backend/prisma/migrations/20261219174500_superadmin_submitted_legacy/migration.sql
INSERT INTO "Admin" VALUES ('normal','admin');
INSERT INTO "Member"(id,status,"paymentStatus","paymentProofUrl") VALUES
('orphan-ok','approved','submitted',null),('orphan-admin','approved','submitted',null),
('orphan-proof','approved','submitted','present'),('orphan-pending','approved','submitted',null),
('orphan-rejected','approved','submitted',null),('orphan-noaudit','approved','submitted',null),
('orphan-unapproved','pending','submitted',null),('orphan-archived','approved','submitted',null);
UPDATE "Member" SET "isArchived"=true WHERE id='orphan-archived';
INSERT INTO "PaymentSubmission" VALUES ('membership','orphan-pending','pending'),('membership','orphan-rejected','rejected');
INSERT INTO "MemberAuditLog" SELECT id,'historical_payment_recorded','super','super_admin','old register evidence' FROM "Member" WHERE id LIKE 'orphan-%' AND id NOT IN ('orphan-admin','orphan-noaudit');
INSERT INTO "MemberAuditLog" VALUES ('orphan-admin','historical_payment_recorded','normal','admin','old register evidence');
UPDATE "Member" SET "paymentStatus"='recorded' WHERE id='orphan-ok';
DO $test$
DECLARE target text;
BEGIN
  IF (SELECT "paymentStatus" FROM "Member" WHERE id='orphan-ok') <> 'recorded' THEN RAISE EXCEPTION 'Super Admin correction failed'; END IF;
  FOREACH target IN ARRAY ARRAY['orphan-admin','orphan-proof','orphan-pending','orphan-rejected','orphan-noaudit','orphan-unapproved','orphan-archived','verified'] LOOP
    BEGIN
      UPDATE "Member" SET "paymentStatus"='recorded' WHERE id=target;
      RAISE EXCEPTION 'unexpected historical correction: %',target USING ERRCODE='XX000';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM NOT LIKE 'Use the authorized historical membership payment action.%' THEN RAISE; END IF;
    END;
  END LOOP;
  IF (SELECT count(*) FROM "PaymentSubmission") <> 3 THEN RAISE EXCEPTION 'payment evidence changed'; END IF;
END
$test$;
ROLLBACK;
