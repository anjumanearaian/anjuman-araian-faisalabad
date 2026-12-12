-- GOV-05/09/11: fresh isolated CI database only; no production connection.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE TABLE public."Member" (id text PRIMARY KEY);
INSERT INTO public."Member" VALUES ('synthetic-1');
\ir ../backend/sql/install-profile-completion-reminder-ledger.sql
-- Rerunning an additive installation preserves existing history.
INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","lastAttemptAt","lastOutcome")
VALUES ('synthetic-1', CURRENT_TIMESTAMP, 'claimed');
\ir ../backend/sql/install-profile-completion-reminder-ledger.sql
DO $$
DECLARE affected int;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public."ProfileCompletionReminderLedger"'::regclass) THEN
    RAISE EXCEPTION 'RLS disabled';
  END IF;
  INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","lastAttemptAt","lastOutcome")
    VALUES ('synthetic-1', CURRENT_TIMESTAMP, 'claimed')
    ON CONFLICT ("memberId") DO UPDATE SET "lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
    WHERE NOT "ProfileCompletionReminderLedger"."optedOut"
      AND ("ProfileCompletionReminderLedger"."lastAttemptAt" IS NULL
        OR "ProfileCompletionReminderLedger"."lastAttemptAt" <= CURRENT_TIMESTAMP - INTERVAL '10 days');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Duplicate claim'; END IF;
  UPDATE public."ProfileCompletionReminderLedger" SET "lastAttemptAt"=CURRENT_TIMESTAMP - INTERVAL '11 days';
  INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","lastAttemptAt","lastOutcome")
    VALUES ('synthetic-1', CURRENT_TIMESTAMP, 'claimed')
    ON CONFLICT ("memberId") DO UPDATE SET "lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
    WHERE NOT "ProfileCompletionReminderLedger"."optedOut"
      AND ("ProfileCompletionReminderLedger"."lastAttemptAt" IS NULL
        OR "ProfileCompletionReminderLedger"."lastAttemptAt" <= CURRENT_TIMESTAMP - INTERVAL '10 days');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'Cooldown does not release'; END IF;
  UPDATE public."ProfileCompletionReminderLedger"
    SET "optedOut"=true, "lastAttemptAt"=CURRENT_TIMESTAMP - INTERVAL '11 days';
  INSERT INTO public."ProfileCompletionReminderLedger" ("memberId","lastAttemptAt","lastOutcome")
    VALUES ('synthetic-1', CURRENT_TIMESTAMP, 'claimed')
    ON CONFLICT ("memberId") DO UPDATE SET "lastAttemptAt"=EXCLUDED."lastAttemptAt","lastOutcome"='claimed'
    WHERE NOT "ProfileCompletionReminderLedger"."optedOut";
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'Opt-out bypassed'; END IF;
  BEGIN
    INSERT INTO public."ProfileCompletionReminderLedger" ("memberId") VALUES ('nonexistent');
    RAISE EXCEPTION 'Orphan accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    DELETE FROM public."Member" WHERE id='synthetic-1';
    RAISE EXCEPTION 'Audit parent deleted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  BEGIN
    UPDATE public."ProfileCompletionReminderLedger" SET "lastOutcome"='invented';
    RAISE EXCEPTION 'Invalid outcome accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM * FROM public."ProfileCompletionReminderLedger";
    RAISE EXCEPTION 'Private ledger readable';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  BEGIN
    INSERT INTO public."ProfileCompletionReminderLedger" ("memberId") VALUES ('synthetic-1');
    RAISE EXCEPTION 'Anonymous ledger write permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PASS: isolated ledger FK, retention, rerun, cooldown, deduplication, opt-out, constraints, RLS and denied roles' AS evidence;
