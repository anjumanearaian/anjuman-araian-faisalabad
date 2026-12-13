// GOV-05/09/10/11. Emit SQL only. Never run during builds or open a database connection.
import {readFileSync} from 'node:fs';
export function reminderRelease() {
  const parts=['registration','profile-completion'].map(name=>{
    const source=readFileSync(new URL('../backend/sql/install-'+name+'-reminder-ledger.sql',import.meta.url),'utf8');
    const match=source.match(/^BEGIN;([\s\S]+)COMMIT;\s*$/m);
    if(!match || /^(BEGIN|COMMIT|ROLLBACK);/m.test(match[1]))throw Error('Unexpected transaction boundaries');
    return match[1];
  });
  return `BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
${parts.join('\n')}
DO $verify$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public."RegistrationReminderLedger"'::regclass
      AND tgname='guard_membership_notice_budget' AND tgenabled='O')
    OR (SELECT count(*) FROM pg_class WHERE oid IN ('public."RegistrationReminderLedger"'::regclass,
      'public."ProfileCompletionReminderLedger"'::regclass) AND relrowsecurity)<>2
    OR (SELECT count(*) FROM pg_index WHERE indexrelid IN ('public.registration_interest_due_idx'::regclass,
       'public.membership_draft_due_idx'::regclass,'public.reminder_member_email_idx'::regclass) AND indisvalid)<>3
    OR to_regclass('public.membership_ready_due_idx') IS NULL
    OR (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='RegistrationReminderLedger' AND column_name IN ('mailboxFull','attemptHistory'))<>2
    OR to_regclass('public."PendingMembershipInterest"') IS NULL THEN
    RAISE EXCEPTION 'Reminder installation incomplete';
  END IF;
END $verify$;
COMMIT;`;
}
if (process.argv.includes('--print-sql'))console.log(reminderRelease());
