-- GOV-04/05/09/11/14. Only the disposable CI database.
DO $$BEGIN IF current_database()<>'membership_receipt_fixture' THEN RAISE EXCEPTION 'Refusing non-fixture database'; END IF; END$$;
ALTER TABLE "Member" ADD COLUMN "isArchived" boolean NOT NULL DEFAULT false, ADD COLUMN "archivedAt" timestamp, ADD COLUMN "archivedByName" text, ADD COLUMN "archiveReason" text;
CREATE TABLE "MemberAuditLog" (id text PRIMARY KEY DEFAULT gen_random_uuid()::text, "memberId" text NOT NULL REFERENCES "Member"(id), action text NOT NULL, "actorAdminId" text, "actorName" text, "actorRole" text, reason text, "beforeData" jsonb, "afterData" jsonb, "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE "PaymentSubmission" (id text PRIMARY KEY DEFAULT gen_random_uuid()::text, "sourceType" text NOT NULL, "sourceRecordId" text, "memberId" text, status text NOT NULL, "financeTransactionId" text REFERENCES "FinanceTransaction"(id), category text NOT NULL, amount double precision NOT NULL, currency text NOT NULL DEFAULT 'PKR');
\ir ../backend/prisma/migrations/20261220113000_legacy_incomplete_identity_recovery/migration.sql
CREATE TRIGGER fixture_member_payment_guard BEFORE UPDATE OF "paymentStatus" ON "Member" FOR EACH ROW EXECUTE FUNCTION require_approved_payment_submission();
\ir ../backend/prisma/migrations/20261225090000_office_access/migration.sql
