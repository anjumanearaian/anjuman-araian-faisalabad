# Backup and Recovery Plan

Before launch:
- Backup database
- Backup environment variables
- Tag stable GitHub release

Recovery:
- Restore database backup
- Redeploy stable commit
## Membership reminders (GOV-05/09/10/11)

- Confirm the production Postgres project against the effective Vercel connection, in order POSTGRES_PRISMA_URL, POSTGRES_URL, DATABASE_URL. Record only a project reference. Never publish credentials or dumps.
- Keep reminder flags off. Verify a current encrypted application database backup by restoring into an isolated database without outbound mail. Compare schema, row counts, references and permissions. Record the backup date, restore test and reviewer before approval. A synthetic test alone does not verify production recovery.
- Run node scripts/reminder-release.mjs --print-sql from the reviewed revision. Rehearse the output on the restored copy before running the approved transaction once in the production SQL editor during a quiet window. The script itself does not connect or send mail. On lock timeout roll back and reschedule. Keep existing ledgers and reconcile any older attempts first.
- Verify a controlled test inbox, OTP, consent withdrawal, completion and ten-day boundaries in staging. Confirm CRON_SECRET, SMTP and daily-membership at 09:00 Pakistan time. Use the existing job only. Enable REGISTRATION_REMINDERS_ENABLED for drafts, MEMBERSHIP_INTEREST_ENABLED plus build flag VITE_MEMBERSHIP_INTEREST_ENABLED for explicit interest and PROFILE_COMPLETION_REMINDERS_ENABLED for approved incomplete profiles only after approval. Values are the string true. Check the first scheduled result without invoking the production job manually.
- To stop, disable the three server flags and redeploy. Preserve ledgers and trigger. Do not roll back to a revision that sends without flags while the tables exist.

Weekly and pre-update procedure (AEA-BK-01, GOV-05/09/10/11): [Windows custodian guide](scripts/recovery/README.md).
