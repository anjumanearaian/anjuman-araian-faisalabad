-- Synthetic CI fixture only. Never run against production.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE TABLE public."FinanceCustodian" (id text primary key, name text not null);
CREATE TABLE public."FinanceInternalTransfer" (id text primary key, "status" text not null, "initiatedByAdminId" text, "confirmedByAdminId" text, "confirmedByRole" text, "confirmedAt" timestamp);
CREATE TABLE public."GovernanceMeeting" (id text primary key);
CREATE TABLE public."MeetingAgendaItem" (id text primary key, "meetingId" text references public."GovernanceMeeting"(id), "itemNo" integer);
CREATE TABLE public."MeetingApproval" (id text primary key, "meetingId" text references public."GovernanceMeeting"(id), "approvalType" text);
CREATE TABLE public."MeetingAssignment" (id text primary key, "meetingId" text references public."GovernanceMeeting"(id), "isActive" boolean);
CREATE TABLE public."Member" (id text primary key, "fullName" text, "authUserId" text, "paymentProofUrl" text, "membershipType" text, "additionalPhotos" text, "paymentStatus" text);
CREATE TABLE public."FormDraft" ("authUserId" text, "formType" text, "paymentStatus" text, "updatedAt" timestamp);
CREATE TABLE public."PaymentSubmission" (id bigint generated always as identity primary key, "sourceType" text, "sourceRecordId" text, "sourceKey" text, "memberId" text, "payerName" text, "senderName" text, "category" text, "amount" double precision, "currency" text, "proofUrl" text, "supportingDocuments" text, "description" text, "status" text, "reviewedByAdminId" text, "reviewedByName" text, "reviewedByRole" text, "reviewedAt" timestamp, "reviewNote" text, "cashBookNo" text, "financeTransactionId" text, "createdAt" timestamp default now(), "updatedAt" timestamp default now());
CREATE TABLE public."PaymentSubmissionAuditLog" ("submissionId" bigint, "action" text, "actorName" text, "actorRole" text, "beforeData" jsonb, "afterData" jsonb);
INSERT INTO public."FinanceCustodian" VALUES ('fixture-custodian','Synthetic custodian');
INSERT INTO public."FinanceInternalTransfer" VALUES ('fixture-transfer','pending','fixture-admin',NULL,NULL,NULL);
INSERT INTO public."GovernanceMeeting" VALUES ('fixture-meeting');
INSERT INTO public."MeetingAgendaItem" VALUES ('fixture-agenda','fixture-meeting',1);
INSERT INTO public."MeetingApproval" VALUES ('fixture-approval','fixture-meeting','minutes');
INSERT INTO public."MeetingAssignment" VALUES ('fixture-assignment','fixture-meeting',true);
INSERT INTO public."Member" VALUES ('fixture-member','Synthetic member','fixture-auth',NULL,'ordinary',NULL,'pending');
INSERT INTO public."FormDraft" VALUES ('fixture-auth','membership','pending',now());
\ir ../backend/prisma/migrations/20260927193000_complete_finance_resubmission_and_transfer_guards/migration.sql
CREATE TEMP TABLE baseline AS SELECT
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."FinanceCustodian" t) custodian,
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."FinanceInternalTransfer" t) transfers,
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingAgendaItem" t) agenda,
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingApproval" t) approvals,
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingAssignment" t) assignments,
  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."Member" t) members;
\ir ../backend/prisma/migrations/20261211_database_security_hardening/migration.sql
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM baseline b WHERE b.custodian IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."FinanceCustodian" t)
    OR b.transfers IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."FinanceInternalTransfer" t)
    OR b.agenda IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingAgendaItem" t)
    OR b.approvals IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingApproval" t)
    OR b.assignments IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."MeetingAssignment" t)
    OR b.members IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public."Member" t)) THEN RAISE EXCEPTION 'Fixture data changed'; END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('FinanceCustodian','FinanceInternalTransfer') AND c.relrowsecurity AND NOT c.relforcerowsecurity) <> 2 THEN RAISE EXCEPTION 'RLS missing'; END IF;
  IF has_table_privilege('anon','public."FinanceCustodian"','SELECT') OR has_table_privilege('authenticated','public."FinanceInternalTransfer"','SELECT') THEN RAISE EXCEPTION 'Client access granted'; END IF;
  IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('sync_membership_payment_resubmission','guard_finance_internal_transfer_confirmation') AND NOT p.prosecdef AND p.proconfig IS NOT NULL AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')) <> 2 THEN RAISE EXCEPTION 'Function hardening missing'; END IF;
  IF (SELECT count(*) FROM pg_indexes WHERE schemaname='public' AND indexname IN ('MeetingAgendaItem_meetingId_itemNo_idx','MeetingApproval_meetingId_approvalType_idx','MeetingAssignment_meetingId_isActive_idx')) <> 3 THEN RAISE EXCEPTION 'Missing indexes'; END IF;
END $$;
-- Exercise existing trigger behavior with fictional rows.
DO $$
BEGIN
  BEGIN
    UPDATE public."FinanceInternalTransfer" SET status='confirmed',"confirmedByRole"='unauthorized',"confirmedAt"=now() WHERE id='fixture-transfer';
    RAISE EXCEPTION 'Unauthorized confirmation accepted' USING ERRCODE='check_violation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Only Finance Secretary%' THEN RAISE; END IF;
  END;
  UPDATE public."FinanceInternalTransfer" SET status='confirmed',"confirmedByRole"='finance_secretary',"confirmedByAdminId"='fixture-reviewer',"confirmedAt"=now() WHERE id='fixture-transfer';
  BEGIN
    UPDATE public."FinanceInternalTransfer" SET status='pending' WHERE id='fixture-transfer';
    RAISE EXCEPTION 'Confirmed transfer reopened' USING ERRCODE='check_violation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'A confirmed internal transfer%' THEN RAISE; END IF;
  END;
  UPDATE public."Member" SET "paymentProofUrl"='synthetic-proof-1' WHERE id='fixture-member';
  IF (SELECT count(*) FROM public."PaymentSubmission" WHERE "sourceRecordId"='fixture-member' AND "amount"=1000 AND status='pending') <> 1 THEN RAISE EXCEPTION 'Payment submission not generated'; END IF;
  UPDATE public."PaymentSubmission" SET status='rejected' WHERE "sourceRecordId"='fixture-member';
  UPDATE public."Member" SET "paymentProofUrl"='synthetic-proof-2' WHERE id='fixture-member';
  IF (SELECT count(*) FROM public."PaymentSubmission" WHERE "sourceRecordId"='fixture-member' AND "proofUrl"='synthetic-proof-2' AND status='pending') <> 1 THEN RAISE EXCEPTION 'Resubmission failed'; END IF;
  IF (SELECT count(*) FROM public."PaymentSubmissionAuditLog") <> 1 THEN RAISE EXCEPTION 'Audit record missing'; END IF;
  UPDATE public."PaymentSubmission" SET status='approved' WHERE "sourceRecordId"='fixture-member';
  BEGIN
    UPDATE public."Member" SET "paymentProofUrl"='synthetic-proof-3' WHERE id='fixture-member';
    RAISE EXCEPTION 'Approved payment modified' USING ERRCODE='check_violation';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'This membership payment is already Finance Verified%' THEN RAISE; END IF;
  END;
END $$;
SELECT 'PASS: synthetic fixture unchanged by migration; RLS, permissions, functions, indexes, finance guard and membership payment trigger verified' AS result;
