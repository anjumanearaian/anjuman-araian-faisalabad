-- Run only after a verified backup/restore and admin release approval.
-- This intentionally is not an auto-applied Prisma migration.
BEGIN;
CREATE TABLE IF NOT EXISTS public."RegistrationReminderLedger" (
  "authUserId" text PRIMARY KEY REFERENCES public."AuthUser"("id") ON DELETE CASCADE,
  "lastAttemptAt" timestamptz,
  "lastSentAt" timestamptz,
  "guideAttemptedAt" timestamptz,
  "lastOutcome" text NOT NULL DEFAULT 'none' CHECK ("lastOutcome" IN ('none','claimed','sent','failed','skipped')),
  "optedOut" boolean NOT NULL DEFAULT false
);
ALTER TABLE public."RegistrationReminderLedger" ADD COLUMN IF NOT EXISTS "guideAttemptedAt" timestamptz;
ALTER TABLE public."RegistrationReminderLedger" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."RegistrationReminderLedger" FROM PUBLIC, anon, authenticated;
-- GOV-10. Older ledgers did not count sends. Suppress ambiguous histories.
ALTER TABLE public."RegistrationReminderLedger" ADD COLUMN IF NOT EXISTS "noticeCount" smallint CHECK ("noticeCount" BETWEEN 0 AND 2);
UPDATE public."RegistrationReminderLedger" SET "noticeCount"=CASE WHEN "lastAttemptAt" IS NULL AND "lastSentAt" IS NULL THEN 0 ELSE 2 END WHERE "noticeCount" IS NULL;
ALTER TABLE public."RegistrationReminderLedger" ALTER COLUMN "noticeCount" SET DEFAULT 0, ALTER COLUMN "noticeCount" SET NOT NULL;
-- GOV-03/05/09/10. No historical sign-in is implicit consent.
ALTER TABLE public."RegistrationReminderLedger" ADD COLUMN IF NOT EXISTS "interestAt" timestamptz;
-- GOV-05/09/12. Preserve prior claims. Keep only the two permitted outcomes, without addresses.
ALTER TABLE public."RegistrationReminderLedger" ADD COLUMN IF NOT EXISTS "mailboxFull" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "attemptHistory" jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE OR REPLACE VIEW public."PendingMembershipInterest" WITH (security_invoker=true) AS
SELECT r."authUserId", r."interestAt", u.email
FROM public."RegistrationReminderLedger" r JOIN public."AuthUser" u ON u.id=r."authUserId"
WHERE NOT r."optedOut" AND r."interestAt" IS NOT NULL
  AND u."verifiedAt" IS NOT NULL AND u."verifiedAt" <= r."interestAt"
  AND u.email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
  AND NOT EXISTS (SELECT 1 FROM public."FormDraft" f WHERE f."authUserId"=u.id AND f."formType"='membership')
  AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email));
REVOKE ALL ON public."PendingMembershipInterest" FROM PUBLIC, anon, authenticated;
-- GOV-05/10: reject stale writers that try to claim without consuming a slot.
CREATE OR REPLACE FUNCTION public.guard_membership_notice_budget() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW."noticeCount" <> (CASE WHEN NEW."lastAttemptAt" IS NULL THEN 0 ELSE 1 END) THEN
      RAISE EXCEPTION 'Invalid initial reminder budget';
    END IF;
  ELSIF NEW."lastAttemptAt" IS DISTINCT FROM OLD."lastAttemptAt" THEN
    IF NEW."lastAttemptAt" IS NULL OR NEW."noticeCount"<>OLD."noticeCount"+1
       OR NEW."lastAttemptAt"<OLD."lastAttemptAt"+interval '240 hours' THEN
      RAISE EXCEPTION 'Invalid reminder interval or count';
    END IF;
  ELSIF NEW."noticeCount"<>OLD."noticeCount" THEN
    RAISE EXCEPTION 'Cannot reset reminder budget';
  END IF;
  IF NEW."lastOutcome"='claimed' THEN
    NEW."mailboxFull":=false;
  END IF;
  IF TG_OP='UPDATE' AND OLD."lastOutcome"='claimed' AND NEW."lastOutcome" IN ('sent','failed','skipped')
     AND NEW."lastAttemptAt"=OLD."lastAttemptAt" AND jsonb_array_length(OLD."attemptHistory")<2 THEN
    NEW."attemptHistory":=OLD."attemptHistory" || jsonb_build_array(jsonb_build_object(
      'at',NEW."lastAttemptAt",'outcome',CASE WHEN NEW."mailboxFull" THEN 'mailbox_full' ELSE NEW."lastOutcome" END));
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER guard_membership_notice_budget BEFORE INSERT OR UPDATE
ON public."RegistrationReminderLedger" FOR EACH ROW EXECUTE FUNCTION public.guard_membership_notice_budget();
-- GOV-05/10: index only the unsuppressed interest queue and pending drafts.
CREATE INDEX IF NOT EXISTS registration_interest_due_idx ON public."RegistrationReminderLedger" ("interestAt","authUserId")
  WHERE "interestAt" IS NOT NULL AND NOT "optedOut" AND "noticeCount"<2;
CREATE INDEX IF NOT EXISTS membership_draft_due_idx ON public."FormDraft" ("updatedAt","authUserId")
  WHERE "formType"='membership' AND status='incomplete' AND completion<100 AND "submittedAt" IS NULL AND "paymentStatus"='pending';
CREATE INDEX IF NOT EXISTS membership_ready_due_idx ON public."FormDraft" ("updatedAt","authUserId")
  WHERE "formType"='membership' AND status='incomplete' AND completion=100 AND "submittedAt" IS NULL AND "paymentStatus"='pending';
CREATE INDEX IF NOT EXISTS reminder_member_email_idx ON public."Member" (lower(email));
COMMIT;
