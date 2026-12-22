# AEA-BK-02 | Browser initiated encrypted online recovery

Status: draft implementation, not production ready. GOV-01/02/05/09/10/11/12/13.
The existing AEA-BK-01 local recovery path is retained as a fallback. Neither this change nor a successful archive overrides the release/recovery gate.

## One-time private setup (owner and recovery custodian)
1. Create **private** GitHub repository `anjumanearaian/anjuman-private-recovery`. Do not change the application repository visibility or store backup data in it. Restrict repository access to designated custodians; protect main and the production-backup environment. Verify Actions quotas/retention and agree cost cap before activation.
2. Copy `aea-backup.yml.example` into that private repository as `.github/workflows/aea-backup.yml`. Review and pin third-party actions by immutable SHA. Prepare a trusted ephemeral Linux runner with Node 22, PostgreSQL 17/18 clients, tar and Git. For PQ recipients require native age 1.4+. Verify the toolchain before entering secrets. Set repository variable AEA_SOURCE_SHA to the reviewed immutable application commit containing the worker, not an arbitrary branch or PR head.
3. Configure environment secrets AEA_BACKUP_SETTINGS (existing validated recovery settings including public encryption recipient, project/team IDs, Vercel read token and Blob access or verified absence), AEA_PG_SERVICE, AEA_PG_PASS and AEA_PG_CA. Reuse the restricted aea_backup role and verify the actual project/user/TLS configuration, never use a superuser or browser/anonymous token. The secret JSON may contain only recipient, project, team, vercelToken, blobToken, blobAbsentVerified. Do not reuse a private decryption key online. Preserve two offline identities. Check managed-scope prerequisites; the existing backup gate rejects nonempty provider Auth/Storage scope until a reviewed export plan covers it. All sensitive credentials must be configured in provider secret settings, not chat, PRs or logs.
4. In Vercel Production only, configure a narrowly scoped GitHub fine-grained token for the **private recovery repository alone**, with Actions read/write and metadata read; no access to application repository or organization administration. Use server-only AEA_BACKUP_ACTIONS_TOKEN and keep AEA_ONLINE_BACKUP_ENABLED unset until review. The token allows dispatch and artifact download; review expiry, rotation, audit and revocation. Do not expose via VITE_*.
5. Review private worker's artifact retention (30 days in template); download encrypted artifacts and keep the approved longer-term off-site retention. No private key in the worker, no automatic production restore. First run must use isolated synthetic data, then controlled live read-only export only with approval. Verify ciphertext, receipt hashes, entire required scope, independently restore in an isolated PostgreSQL environment, reconcile counts and financial totals, and record release SHA/checksum. A green job alone is not a recovery certificate.
6. Obtain release approval after full app build, API contract/authorization tests, independent security review, synthetic runner tests, retention/quotas and restore rehearsal. Enable the server flag only on intended production deployment. Test from mobile and desktop with actual Super Admin, unauthorized user and expired session; check create, concurrent request, successful and failed run, expired/missing artifacts, short-lived downloads; verify no personal data in logs or generated URLs. The dashboard will display availability only after a status check. Keep the existing local button and offline copies until online acceptance. Enable the weekly schedule only after successful independent acceptance and cost review.

## Failure behavior
The web application rejects configuration outside production, checks private repository visibility before listing/dispatch/download, and relies on current-role authorization. A failed job must not publish a backup. The worker uploads only matching encrypted archive and receipt from temporary storage, and checks provider inventory using the existing engine. If managed scope is incomplete, stop; do not silently exclude data. No records, payment status, receipts, schema or roles change. Disable by removing the server flag/revoking the token; retain archives and keys. No backup or deployment is performed by this draft.

## Remaining independent verification
- Existing recovery engine integration, exact deployed commit/main compatibility, PostgreSQL client and age versions, private repository permissions, pinned Actions, and artifact download redirect behavior.
- Verify job logs and audit retention; external receipt/recovery register remains required. Review concurrency races and quotas before accepting automatic schedule.
- Live restore drill and actual production card acceptance under Issue #68 remain pending.

## AEA-BK-02 scope completion and isolated restore test (2026-12-21)
GOV-01/04/05/09/11/12. Source and tests only; nothing applied to production.
- **Migration history** is now required scope. `backup.mjs` archives `supabase_migrations` as `migrations.dump` and fails closed if the backup role cannot read it. Read-only check on 21 Dec 2026 showed `aea_backup` lacks this grant, so backups fail until `migration-history-grant-review.sql` is reviewed and applied by the database owner.
- **Reconciliation evidence** (manifest format 2): exact per-table row counts, function/trigger/policy/index/constraint/RLS counts, monetary `amount` totals and migration count, stored only inside the encrypted manifest (aggregate values, no record contents).
- **Test Restore**: `restore-test.mjs <decrypted-dir> [report.json]` verifies every SHA-256, checks that the dump contains Member, StoredFile, HistoricalMembership, FinanceTransaction, PaymentSubmission, RLS policies and triggers, then restores into an **empty** database named `aea_restore_*` on a local or explicitly declared isolated host in a single transaction, and reconciles exactly. It refuses Supabase/production hosts, the `aea_backup` service, `DATABASE_URL` and non-empty targets. Output is a `VERIFIED PASS`/`VERIFIED FAIL` report.
- Decryption stays offline with the custodian's private identity: `age -d -i <identity> -o snapshot.tar <archive>.tar.age && mkdir d && tar -xf snapshot.tar -C d`, then `node verify.mjs <archive> d` and `node restore-test.mjs d report.json`.
- Production restore remains out of scope: no automatic overwrite path exists. Any production restore requires a fresh verified safety backup, a comparison report and explicit owner authorization (GOV-01/11).

## AEA-BK-03 | One-click encrypted complete backup from the Admin Panel (2026-12-21)
GOV-01/04/05/09/10/11/12. Owner decision (Issue #68 thread, 21 Dec 2026): provide a direct Admin Panel
download now (path B) and keep the private GitHub worker (AEA-BK-02, path A) for automatic weekly backups.
This intentionally relaxes the AEA-BK-02 note "no database export inside the web request", with these
compensating controls:
- Super Admin only (current-role check on every request), Production deployment only (Preview refused because
  it shares production data), disabled unless `AEA_DIRECT_BACKUP_ENABLED=true` and `AEA_BACKUP_AGE_RECIPIENT`
  holds a valid classic age **public** key. A private key is never accepted or stored online.
- Every part is read in a `REPEATABLE READ READ ONLY` transaction and **encrypted on the server** before it leaves,
  so a stolen admin session obtains ciphertext only. No writes, DDL, or restore paths exist on the website.
- The part plan is server-built and HMAC-signed; the browser cannot request other SQL or alter/omit parts.
  Start is limited to 6 per hour per admin; responses are `no-store`; logs contain IDs and counts only.
- Start/end reconciliation (exact row counts, schema object counts, monetary totals, migration count) is sealed in the
  encrypted manifest; if records changed during the backup the file is flagged "re-run advised".

**Contents** (`AEA-Complete-Backup-<UTC time>.aea.tar`): `RESTORE-INSTRUCTIONS.txt`, `receipt.json` (IDs, commit,
deployment, counts of parts; no personal data), `manifest.json.age`, `schema.json` (tables, columns, sequences,
constraints, indexes, functions, triggers, RLS policies, grants), all rows of all public tables, all binary
attachments (`StoredFile.data`, `MatrimonialOfficeEvidence.content`, sliced at 2 MB), migration history, environment
variable **names** only, and `checksums.sha256`. Website source for the same release: "Download Website Backup".

**Owner setup (one time)**
1. Use the existing offline key pair of the local recovery kit, or create one offline: `age-keygen -o aea-backup-identity.txt`.
   Keep the identity file (AGE-SECRET-KEY-1…) offline in two places, e.g. E:\Anjuman-Recovery and a second drive.
2. Vercel > Project > Settings > Environment Variables, **Production only**: `AEA_BACKUP_AGE_RECIPIENT=age1…` (public key)
   and `AEA_DIRECT_BACKUP_ENABLED=true`. Redeploy production. Confirm the key fingerprint shown in the panel.
3. Admin Panel > Complete Backup > **Create & Download Complete Backup**; move the file to E:\Anjuman-Backup.
4. **Verify Backup File** (browser, no key) and then the offline restore test:
   `cd scripts/recovery && npm ci && set PGDATABASE=aea_restore_test && node direct-restore.mjs <file> <identity.txt> report.json`
   against an EMPTY local PostgreSQL 17 database. Only `VERIFIED PASS` counts as a recovery test.

Production restore remains a separate, explicitly authorized operation (fresh safety backup, comparison report, conflict
review). Nothing here overwrites production.
