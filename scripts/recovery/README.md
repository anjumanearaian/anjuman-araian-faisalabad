# AEA-BK-01 | انجمن ارائیاں فیصل آباد
GOV-01/02/03/04/05/09/10/11/12/13 • 2026-12-12 • Proposed for review

**ذمہ داری**۔ مقررہ نگران ہر اتوار کا بیک اپ اور ہر تبدیلی سے پہلے نئی کاپی چیک کرے۔ ڈویلپر اصل ویب سائٹ پر بحالی کی مشق نہ کرے۔ سیکرٹری یا مجاز افسر الگ کاپی اور بحالی کا ریکارڈ دیکھے۔ کسی اپڈیٹ سے پہلے تازہ رسید نہ ملے تو اپڈیٹ روک دیں۔

**وقت**۔ اتوار رات 11 بجے پاکستان۔ لیپ ٹاپ اور انٹرنیٹ دستیاب ہوں، نگران سائن اِن ہو اور درست ڈرائیو لگی ہو۔ پیر کی صبح رسید چیک کریں۔ ہفتہ وار کاپی میں حادثے سے پہلے کے سات دن تک کی تبدیلیاں ضائع ہو سکتی ہیں۔ اہم وصولیوں اور ممبرشپ کی بڑی تبدیلیوں کے فوراً بعد اضافی کاپی بنائیں۔

**بٹن**۔ رجسٹرڈ لیپ ٹاپ پر سپر ایڈمن مینو میں Back up before update دبائیں۔ صرف اپنی درخواست کی صورت میں مقامی ونڈو میں BACKUP لکھیں۔ تکمیل پر نئی فائل اور رسید دیکھیں۔ فولڈر کو نجی رکھیں۔ ہر ہفتے ایک کاپی الگ لاک شدہ ڈرائیو پر رکھ کر ڈرائیو منقطع کریں۔ چابی اسی لیپ ٹاپ تک محدود نہ رکھیں۔

## Custodian installation checklist
- Architecture at base 98b3ae5. AdminPage → constant local protocol → interactive custodian → read-only exports → encrypted archive and external JSON receipt. No web API, production writes, server cron or GitHub runner. Any site can request the prompt. Local account controls, fixed arguments, confirmation and custody of credentials are the security boundary. Only install on a dedicated encrypted Windows account with private ACLs. Never execute a checkout that updates automatically.
- Review and copy this directory alone to a fixed protected local location, outside any repository or synced folder. Use Node 22.18+ with npm, Git, Windows tar, PostgreSQL 17 clients, Windows PowerShell 5.1. Run `npm ci --ignore-scripts` and `node --test test.mjs` there. Use signed scripts if required by local policy.
- On a separate trusted machine generate an age X25519 pair via age-keygen. Verify the public recipient independently. Secure two offline copies of the private identity with designated custodians. Test decryption before reliance. No private decryption key is needed on the laptop.
- Create a private encrypted E:\Anjuman-Backup folder. Create AEA-DESTINATION.txt inside with the single ASCII line AEA-BK-01. Keep space on the system drive for two plaintext staging copies plus the Git mirror. Set Windows timezone to Pakistan. Enable BitLocker or equivalent on both drives. Use a private, encrypted, non-synced user profile. Temporary plaintext is deleted on normal exit, not securely erased.
- Configure libpq service aea_backup with direct or session host, dbname, dedicated read-only backup role able to see all required rows including RLS-protected data, trusted root certificate, sslmode=verify-full and protected password file. Test on a synthetic project first. Never grant backup privileges to a website user. Check every app table, sequence, policy, function, extension and custom grant for restore requirements. Never log secrets.
- Put settings.json in %USERPROFILE%\.aea-recovery with access limited to the custodian and SYSTEM. Use the actual project and team IDs, a restricted Vercel project read token and a token for the dedicated public Blob store. If the provider only supplies a write-capable key, require explicit credential approval and isolate it. For confirmed absence of a Blob store only, replace blobToken with "blobAbsentVerified": true. Reconfirm before every release. Never put these values in VITE variables, chat or GitHub.

```json
{
  "destination":"E:\\Anjuman-Backup",
  "recipient":"age1_REPLACE_WITH_PUBLIC_RECIPIENT",
  "pgService":"aea_backup",
  "team":"team_REPLACE",
  "project":"prj_REPLACE",
  "vercelToken":"LOCAL_ONLY",
  "blobToken":"LOCAL_ONLY"
}
```

- From this directory run `node backup.mjs` against approved isolated fixtures first. After QA, install using `.\windows.ps1 -Mode Install` under the signed-in custodian. Inspect AEA-Weekly-Backup in Task Scheduler, test missed-run catchup and failed drive, check runs.log and LastTaskResult. Sunday 23:00 local, one retry after 30 minutes, 3 hour scheduler limit, shared lock. No automatic email. Investigate failures immediately, verify no active process before manually clearing stale running directory or work-* residue. After a failure check disk, key, network, permissions and quota before retrying. Do not accept .partial or missing receipts.
- After reviewed release approval set VITE_LOCAL_BACKUP=enabled at build time only on the intended deployment. Confirm other roles cannot see the link, confirm cancel, mobile fallback (use the designated PC), laptop launch, concurrent lock and quota. The link does not confirm success. Disable with flag off and rebuild, then `.\windows.ps1 -Mode Remove`. Retain archives and keys. No automatic deployment block is installed.
- Costs and retention. Review egress and remaining disk before each run, no paid upgrade. Full copy per run. Keep 8 weekly and 12 month-end copies plus pre-change copies through acceptance, subject to privacy retention policy. No automatic pruning. Record size, receipt digest separately in a protected register, operator, timestamps, next due, release SHA, status, review and drill date. A hash stored alongside a file alone cannot prevent deliberate substitution.

## What the archive covers
- PostgreSQL public schema including Prisma app users, financial records and StoredFile data. Guard checks baseline Member, StoredFile, minimum 41 tables and empty Supabase managed auth and buckets. Refuse changed scope until reviewed. No platform roles, vault, managed services, external links or custom schemas. Review schema drift and separately escrow custom role definitions, extensions, migrations and permissions.
- Git mirror bundle of fetched refs, including tracked public/uploads and vercel.json. No GitHub issues, PR discussions, secrets, LFS payloads, submodule repositories or uncommitted edits. Archive these separately if introduced.
- Selected Vercel build settings, production commit and aliases when returned, available environment key names only. One public Blob store with path map and hashes. No platform image, private store, DNS, external providers or secret values. Keep a separately encrypted and tested recovery inventory of environment values, DNS, domain ownership, redirect rules, email, MFA recovery and integration settings. Review at every change. Rebuild from the recorded production commit, which may differ from main.
- Pause app edits, uploads and jobs in an approved window for a consistent cross-service snapshot. Compare deployed SHA, project identity, database identity, object counts and referenced URLs with the inventory. Abort release if mismatched. No cross-provider atomic snapshot, point-in-time recovery or guarantee of zero loss.

## Isolated recovery drill
1. Monthly and before first release, use a clean encrypted offline test workspace. Verify the receipt against the independent register. Run `node verify.mjs PATH.tar.age`. Decrypt using `age -d -i OFFLINE_KEY -o drill.tar PATH.tar.age`, inspect with `tar -tf drill.tar`, then extract into a new private empty directory. Run `node verify.mjs PATH.tar.age EXTRACTED_DIR`. Stop on any error.
2. In isolation clone source.bundle with Git and check out the deployed commit. Provision matching PostgreSQL plus reviewed extensions and roles. Use pg_restore --exit-on-error --single-transaction into a NEW isolated empty test database only. Reconcile owners, grants and RLS. No --clean against production. Disable mail, payments, cron and webhooks. Use synthetic records for routine QA. Handle real copies only under explicit protected recovery authorization.
3. Restore each object by objects.json pathname and type to a test store. Reconcile old URLs if the hostname changes. Test file access permissions, member IDs, cards, application totals, financial balances, private documents, admin and denied access. Rebuild with isolated secrets, check routes, log recovery time and evidence, obtain independent sign-off. No automatic failover. Rehearse quarterly with the owner.
4. Incident response. Freeze writes, preserve current state, select last known good receipt, restore separately, reconcile missing days with approved records, obtain explicit cutover approval, monitor and keep previous deployment available for rollback. Never roll back finance data just to undo a code release. Remove temporary copies under policy.

Evidence status PARTIALLY COMPLETE. Local synthetic tests only. Windows, provider credentials, permissions, production SHA metadata, end-to-end staging restore, independent review and release remain gates.

AEA-BK-02 • GOV-01/05/09/11: [Optional local Docker rehearsal](../../recovery-local/README.md). No paid service required.

## Windows setup | AEA-BK-03 GOV-01/05/09/10/11
The distributed Windows package includes Offline and Start-Here.cmd in the same folder. Extract first. The launcher checks both source hashes, asks before copying to E: and checks prerequisites. It never certifies a live backup. The source snapshots are packaged separately and are not committed to Git. If script execution is restricted, leave policy intact and have your administrator review and sign the scripts. Manual fallback: copy the Offline directory to a private drive.

After setting up protected settings, drive marker, key escrow and the libpq role as documented above, copy only the recovery scripts, package.json and lockfile to %USERPROFILE%\.aea-recovery\kit. On a clean approved Windows account run .\Install-Weekly.ps1 from that permanent directory using Windows PowerShell 5.1. This adds dependency and synthetic tests before a confirmed first export. Check the receipt and complete the authorized isolated restore outside the installer before confirming RESTORED. Cancelling leaves the task unregistered. The confirmation records operator judgment only. Verify Task Scheduler and the first actual scheduled receipt. Never run unreviewed source on a credential-bearing workstation.

## Monitoring and package delivery (AEA-BK-01/03, GOV-05/10/11/12)
Run `node status.mjs` each Monday and before release. Nonzero exit stops release. Check local destination, latest failure, receipt age, archive checksum and stale lock; inspect Task Scheduler LastTaskResult separately. PASS certifies only a recent matching archive hash, never restoration. Escalate failures to the designated custodian through the existing office process. No new schedule, paid service or automatic remote alert is installed.

From a clean reviewed complete checkout, run `node scripts/build-windows-package.mjs OUTPUT_DIRECTORY`, with output outside the checkout. Verify the versioned ZIP, nested source ZIP, Git bundle and SHA-256 sidecars on Windows. Publish the tested ZIP and checksum as approved GitHub Release assets for a durable download URL. A local path or expiring Actions artifact is not permanent hosting. Never include live databases or keys. No completed package or installation is claimed before testing and publication.

## Restricted backup role compatibility (AEA-BK-01, GOV-01/05/09/11/12)
The dedicated backup role uses SELECT grants and explicit SELECT policies on protected public tables, not BYPASSRLS. Before dumping, the kit requires table and sequence read coverage, a full-row SELECT policy on each RLS-active table without a restrictive SELECT policy, both Member and StoredFile, at least 41 tables and a non-elevated role. The native dump uses `--enable-row-security --inserts` and a custom archive. Stop if scope or role changes. These checks do not replace independent restore verification and an approved quiet backup window.

The existing managed-scope check cannot read auth.users or storage tables under the restricted role. Do NOT grant access to those source tables or disable RLS. The proposed `managed-scope-review.sql` exposes only three aggregate counts in a non-API private schema, solely to aea_backup. It is a review-only script, not an applied migration. Before separately authorized installation, test permissions/denials and counts on a disposable Supabase-compatible fixture, verify the schema is not exposed, and confirm the owner can see all managed rows. Any missing view or nonzero managed count blocks the automated backup. Until reviewed installation, the local manual public-schema dump remains separate from the complete archive. Existing production records, roles and settings are not changed by this PR. Do not deploy until protected archive and isolated restore acceptance are documented.
