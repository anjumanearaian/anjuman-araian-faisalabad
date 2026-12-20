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
-- Reactivation fixture: only synthetic data. Keep rejected payment evidence intact.
ALTER TABLE "Member" ADD COLUMN "memberNo" text, ADD COLUMN "membershipType" text,
  ADD COLUMN cnic text, ADD COLUMN phone text, ADD COLUMN "fullName" text, ADD COLUMN "approvedAt" timestamp;
ALTER TABLE "MemberAuditLog" ADD COLUMN id bigint GENERATED ALWAYS AS IDENTITY,
  ADD COLUMN "beforeData" jsonb, ADD COLUMN "afterData" jsonb;
ALTER TABLE "PaymentSubmission" ADD COLUMN "financeTransactionId" text;
\ir ../backend/prisma/migrations/20261220093000_historical_membership_recovery/migration.sql
INSERT INTO "Member"(id,status,"paymentStatus","paymentProofUrl","memberNo","membershipType",cnic,phone,"fullName")
SELECT x,'deceased','pending','existing-proof',x,'life',x,x,x FROM unnest(ARRAY['recover-ok','recover-no-event','recover-role','recover-active','recover-finance','recover-duplicate','recover-identity']) x;
INSERT INTO "Member"(id,status,"paymentStatus","memberNo","membershipType",cnic,phone,"fullName")
VALUES ('duplicate','pending','pending','recover-duplicate.','life','different','different','different');
INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId",status,"financeTransactionId") VALUES
('membership','recover-ok','rejected',NULL),('membership','recover-active','pending',NULL),('membership','recover-finance','rejected','posted-id');
INSERT INTO "MemberAuditLog" ("memberId",action,"beforeData")
SELECT id,'updated',jsonb_build_object('status','approved','paymentStatus','recorded','memberNo',"memberNo",'membershipType',"membershipType",'cnic',CASE WHEN id='recover-identity' THEN 'different' ELSE cnic END,'approvedAt','2026-09-01T10:00:00') FROM "Member" WHERE id LIKE 'recover-%';
INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorRole",reason,"beforeData","afterData")
SELECT "memberId",'historical_membership_reactivated',CASE WHEN "memberId"='recover-role' THEN 'normal' ELSE 'super' END,'super_admin','Verified administrative correction',jsonb_build_object('status','deceased','paymentStatus','pending'),jsonb_build_object('historicalAuditId',id::text,'historicalReference','Old register 123') FROM "MemberAuditLog" WHERE action='updated' AND "memberId" LIKE 'recover-%' AND "memberId"<>'recover-no-event';
UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id='recover-ok';
DO $test$
DECLARE target text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Member" WHERE id='recover-ok' AND status='approved' AND "paymentStatus"='recorded' AND "paymentProofUrl"='existing-proof' AND "approvedAt"='2026-09-01T10:00:00') THEN RAISE EXCEPTION 'historical reactivation failed'; END IF;
  FOREACH target IN ARRAY ARRAY['recover-no-event','recover-role','recover-active','recover-finance','recover-duplicate','recover-identity'] LOOP
    BEGIN
      UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id=target;
      RAISE EXCEPTION 'unexpected recovery: %',target USING ERRCODE='XX000';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      IF SQLERRM NOT LIKE 'Use the authorized historical membership payment action.%' THEN RAISE; END IF;
    END;
  END LOOP;
  IF (SELECT count(*) FROM "PaymentSubmission") <> 6 OR NOT EXISTS (SELECT 1 FROM "PaymentSubmission" WHERE "sourceRecordId"='recover-ok' AND status='rejected' AND "financeTransactionId" IS NULL) THEN RAISE EXCEPTION 'payment evidence changed'; END IF;
END
$test$;
-- Return-to-Pending historical recovery; new pending applications remain blocked.
\ir ../backend/prisma/migrations/20261220103000_pending_historical_reactivation/migration.sql
INSERT INTO "Member"(id,status,"paymentStatus","paymentProofUrl","memberNo","membershipType",cnic,phone,"fullName")
VALUES ('pending-legacy','pending','submitted','old-proof','pending-legacy','life','old-id','legacy-phone','legacy-name'),
('pending-new','pending','submitted',NULL,'pending-new','life','new-id','new-phone','new-name');
INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId",status,"financeTransactionId") VALUES ('membership','pending-legacy','rejected',NULL);
INSERT INTO "MemberAuditLog" ("memberId",action,"beforeData")
VALUES ('pending-legacy','updated',jsonb_build_object('status','approved','paymentStatus','recorded','memberNo','pending-legacy','membershipType','life','cnic','old-id','approvedAt','2026-09-01T10:00:00'));
INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorRole",reason,"beforeData","afterData")
SELECT "memberId",'historical_membership_reactivated','super','super_admin','Confirmed old register correction',jsonb_build_object('status','pending','paymentStatus','submitted'),jsonb_build_object('historicalAuditId',id::text,'historicalReference','Old register 123') FROM "MemberAuditLog" WHERE "memberId"='pending-legacy' AND action='updated';
INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorRole",reason,"beforeData","afterData")
VALUES ('pending-new','historical_membership_reactivated','super','super_admin','Insufficient prior evidence',jsonb_build_object('status','pending','paymentStatus','submitted'),jsonb_build_object('historicalAuditId','missing','historicalReference','Unverified reference'));
UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id='pending-legacy';
DO $test$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM "Member" WHERE id='pending-legacy' AND status='approved' AND "paymentStatus"='recorded' AND "paymentProofUrl"='old-proof') THEN RAISE EXCEPTION 'pending legacy recovery failed'; END IF;
 BEGIN
  UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id='pending-new';
  RAISE EXCEPTION 'new pending application bypass' USING ERRCODE='XX000';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN
  IF SQLERRM NOT LIKE 'Use the authorized historical membership payment action.%' THEN RAISE; END IF;
 END;
 IF NOT EXISTS (SELECT 1 FROM "PaymentSubmission" WHERE "sourceRecordId"='pending-legacy' AND status='rejected' AND "financeTransactionId" IS NULL) THEN RAISE EXCEPTION 'rejected payment evidence changed'; END IF;
END
$test$;
-- Recovery of historical placeholder identity: real different valid CNIC remains denied.
ALTER TABLE "Member" ADD COLUMN "cnicFrontUrl" text, ADD COLUMN "cnicBackUrl" text;
CREATE TABLE "FinanceTransaction" ("memberId" text, category text);
\ir ../backend/prisma/migrations/20261220113000_legacy_incomplete_identity_recovery/migration.sql
INSERT INTO "Member"(id,status,"paymentStatus","paymentProofUrl","memberNo","membershipType",cnic,phone,"fullName","cnicFrontUrl","cnicBackUrl")
SELECT x,'pending','submitted','preserved-proof',x,'life','00000-'||lpad(i::text,7,'0')||'-1',x,x,'front',CASE WHEN x='placeholder-doc' THEN NULL ELSE 'back' END
FROM unnest(ARRAY['placeholder-ok','placeholder-doc','placeholder-other-valid','placeholder-unconfirmed','placeholder-name','placeholder-active','placeholder-finance','placeholder-ref']) WITH ORDINALITY AS t(x,i);
INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId",status,"financeTransactionId") VALUES
('membership','placeholder-ok','rejected',NULL),('membership','placeholder-active','pending',NULL);
INSERT INTO "FinanceTransaction" VALUES ('placeholder-finance','Life Membership Fee');
INSERT INTO "MemberAuditLog" ("memberId",action,"beforeData")
SELECT id,'updated',jsonb_build_object('status','approved','paymentStatus','recorded','memberNo',"memberNo",'membershipType',"membershipType",'cnic',CASE WHEN id='placeholder-other-valid' THEN '99999-9999999-9' ELSE 'IMPORT-OLD' END,'fullName',CASE WHEN id='placeholder-name' THEN 'different' ELSE "fullName" END,'approvedAt','2026-09-01T10:00:00') FROM "Member" WHERE id LIKE 'placeholder-%';
INSERT INTO "MemberAuditLog" ("memberId",action,"actorAdminId","actorRole",reason,"beforeData","afterData")
SELECT "memberId",'historical_membership_reactivated','super','super_admin','Reviewed old incomplete identity and register',jsonb_build_object('status','pending','paymentStatus','submitted'),jsonb_build_object('historicalAuditId',id::text,'historicalReference','Old register 123','confirmedLegacyIdentity',"memberId"<>'placeholder-unconfirmed','identityReviewReference',CASE WHEN "memberId"='placeholder-ref' THEN '' ELSE 'Office review 123' END) FROM "MemberAuditLog" WHERE "memberId" LIKE 'placeholder-%' AND action='updated';
UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id='placeholder-ok';
DO $test$
DECLARE target text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM "Member" WHERE id='placeholder-ok' AND status='approved' AND "paymentStatus"='recorded' AND "paymentProofUrl"='preserved-proof' AND "cnicFrontUrl"='front' AND "cnicBackUrl"='back' AND "approvedAt"='2026-09-01T10:00:00') THEN RAISE EXCEPTION 'placeholder recovery failed'; END IF;
 FOREACH target IN ARRAY ARRAY['placeholder-doc','placeholder-other-valid','placeholder-unconfirmed','placeholder-name','placeholder-active','placeholder-finance','placeholder-ref'] LOOP
  BEGIN
   UPDATE "Member" SET status='approved',"paymentStatus"='recorded',"approvedAt"='2026-09-01T10:00:00' WHERE id=target;
   RAISE EXCEPTION 'unexpected placeholder recovery: %',target USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
   IF SQLERRM NOT LIKE 'Use the authorized historical membership payment action.%' THEN RAISE; END IF;
  END;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM "PaymentSubmission" WHERE "sourceRecordId"='placeholder-ok' AND status='rejected' AND "financeTransactionId" IS NULL) THEN RAISE EXCEPTION 'rejected payment evidence changed'; END IF;
END
$test$;
ROLLBACK;
