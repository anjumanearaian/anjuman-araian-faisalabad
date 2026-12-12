-- GOV-01/05/09/11: additive, manual release only after backup and isolated rehearsal.
BEGIN;
CREATE TABLE IF NOT EXISTS public."ProfileCompletionReminderLedger" (
  "memberId" text PRIMARY KEY REFERENCES public."Member"(id) ON DELETE RESTRICT,
  "lastAttemptAt" timestamptz,
  "lastSentAt" timestamptz,
  "lastOutcome" text NOT NULL DEFAULT 'none'
    CHECK ("lastOutcome" IN ('none','claimed','sent','failed','skipped','complete')),
  "optedOut" boolean NOT NULL DEFAULT false
);
ALTER TABLE public."ProfileCompletionReminderLedger" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."ProfileCompletionReminderLedger" FROM PUBLIC, anon, authenticated;
COMMIT;
