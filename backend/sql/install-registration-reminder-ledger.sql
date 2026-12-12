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
COMMIT;
