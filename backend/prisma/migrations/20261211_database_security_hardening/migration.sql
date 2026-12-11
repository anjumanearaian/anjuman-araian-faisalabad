-- Database-only hardening. Preserve the server-only Data API boundary.
-- Do not force RLS or create browser policies: Prisma uses a trusted server role.
-- Requires a verified backup and staging validation before production.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public."FinanceCustodian" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."FinanceInternalTransfer" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."FinanceCustodian", public."FinanceInternalTransfer" FROM PUBLIC, anon, authenticated;

-- Keep existing SECURITY INVOKER behavior and all trigger logic unchanged.
-- public is needed for existing unqualified application table references.
-- Put pg_temp last to avoid temporary-table shadowing.
ALTER FUNCTION public.sync_membership_payment_resubmission() SET search_path TO pg_catalog, public, pg_temp;
ALTER FUNCTION public.guard_finance_internal_transfer_confirmation() SET search_path TO pg_catalog, public, pg_temp;
REVOKE EXECUTE ON FUNCTION public.sync_membership_payment_resubmission(), public.guard_finance_internal_transfer_confirmation() FROM PUBLIC, anon, authenticated;

-- Restore the composite indexes already declared in Prisma's schema.
CREATE INDEX IF NOT EXISTS "MeetingAgendaItem_meetingId_itemNo_idx" ON public."MeetingAgendaItem" ("meetingId", "itemNo");
CREATE INDEX IF NOT EXISTS "MeetingApproval_meetingId_approvalType_idx" ON public."MeetingApproval" ("meetingId", "approvalType");
CREATE INDEX IF NOT EXISTS "MeetingAssignment_meetingId_isActive_idx" ON public."MeetingAssignment" ("meetingId", "isActive");
COMMIT;
