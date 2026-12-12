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
CREATE OR REPLACE VIEW public."PendingMembershipInterest" WITH (security_invoker=true) AS
SELECT r."authUserId", r."interestAt", u.email
FROM public."RegistrationReminderLedger" r JOIN public."AuthUser" u ON u.id=r."authUserId"
WHERE NOT r."optedOut" AND r."interestAt" IS NOT NULL
  AND u."verifiedAt" IS NOT NULL AND u."verifiedAt" <= r."interestAt"
  AND u.email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'
  AND NOT EXISTS (SELECT 1 FROM public."FormDraft" f WHERE f."authUserId"=u.id AND f."formType"='membership')
  AND NOT EXISTS (SELECT 1 FROM public."Member" m WHERE m."authUserId"=u.id OR lower(m.email)=lower(u.email));
REVOKE ALL ON public."PendingMembershipInterest" FROM PUBLIC, anon, authenticated;
COMMIT;
