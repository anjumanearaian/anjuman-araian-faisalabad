# AEA-068 consolidated closure report
Date: 2026-12-13 Asia/Karachi. GOV-01–13. Issue #68; PR #77.
**Overall release gate: FAIL / NOT READY. Issue remains open.**
This is an evidence report, not a completion certificate. No production writes, SQL installation, email activation, deployment or PR merge performed.

## Baseline and preservation
- Read AGENTS.md, docs/MASTER_TECHNICAL_GOVERNANCE.md, the complete saved AEA-068 specification, Issue #68 and all five issue comments.
- Main and latest READY production deployment metadata: feaaffb9ee9220c9e15da531b1a7ae4fc580f23a. Deployment dpl_7n1LtPePaqr5PwkaNYyxEpnVaESJ is listed as a rollback candidate. Alias/current-serving SHA and artifact retention still need separate verification.
- Prior PR #77 head: 81274cbb10a5cea566f49ca52dabbcfce767e5f5. Branch is six commits ahead, two behind main; merge base 5e2cb802a86678903ae7288ce7b38c78e9f45cb2.
- Recursive non-truncated trees identify BACKUP-AND-RECOVERY.md as the only file changed by both sides. Reconciliation retains main's reminder installation/rollback instructions and the PR's Windows custodian guide link. Preserve all other main and PR changes.
- Five existing checks on the old PR head succeeded: locked invariants/auth/build, isolated-profile-ledger, synthetic-completion, SEO and Vercel Preview Comments. These do not certify the updated head or recovery.
- Connected Supabase inventory has healthy PostgreSQL 17 project xtbxxqivmzadomabtjzv. Effective production connection precedence has NOT been verified; inventory alone is not database identity proof. No application rows or credentials read.

## Changes prepared under PR #77
- Preserve both branches through a two-parent branch synchronization; no main update or PR merge.
- Add read-only status.mjs: checks approved destination marker, latest receipt age, later failed run, SHA-256 mismatch and stale lock; emits no configuration values. PASS explicitly excludes restoration certification.
- Six synthetic monitor tests cover healthy receipt, overdue receipt, corrupt archive, newer failure, missing settings and wrong destination marker. Installer includes these tests.
- Add build-windows-package.mjs: clean committed checkout only; output outside checkout; versioned ZIP, full tracked source ZIP, Git bundle, recovery launchers and SHA-256 sidecars. No provider credentials required. This builder is not a published or tested complete release artifact.
- Extend custodian instructions for monitoring, failure escalation, durable owner-approved release assets and release gates. No duplicate scheduler or paid resources created.

## Consolidated requirement results
| Requirement | Result | Evidence / remaining gate |
|---|---|---|
| Read governance and AEA-068 | VERIFIED PASS | Full documents and Issue #68 comments read |
| Conflict preservation | VERIFIED PASS (source) | GitHub reports mergeable=true at implementation commit 9ce784d279613a93e2d296cceed35fc2b6d00dd6; non-truncated recursive tree confirms zero unintended changes to other main files |
| GitHub source recovery | PARTIALLY COMPLETE | Existing mirror/bundle backup and source packager; actual provider export and restoration not run |
| Supabase/database integration | UNVERIFIED | Inventory only; effective production project, schema, RLS, roles and integrity require authorized isolated verification |
| Vercel integration/rollback | PARTIALLY COMPLETE | READY production revision and rollback candidate listed; capacity, aliases, settings escrow and rollback execution unverified |
| Windows weekly/pre-update workflow (BK-01) | PARTIALLY COMPLETE | Existing fixed confirmation/task/lock; actual installation and scheduler result unverified |
| Docker recovery (BK-02) | BLOCKED | Docker CLI absent; no engine, build, Compose or pg_dump/pg_restore runtime test |
| Windows installation/package (BK-03) | BLOCKED | PostgreSQL clients absent; private installation, ACLs, keys and destination unavailable |
| Encrypted archive round trip | UNVERIFIED | Prior source tests exist; current dependency suite and real encrypted export/decryption not run |
| Database integrity and isolated real restoration | BLOCKED | No verified current production archive, isolated restore target or independent reconciliation evidence |
| Backup monitoring/failure reporting | VERIFIED PASS (synthetic only) | Six monitor tests pass; local operator escalation documented; actual scheduler/kill/drive-failure tests pending |
| Windows source packager | PARTIALLY COMPLETE | JavaScript syntax passes; synthetic runtime test blocked by sandbox denial creating Git config |
| Complete ZIP and permanent download URL | BLOCKED | No complete source checkout or published binary available; do not distribute a partial kit as the requested full ZIP |
| Checksum of deliverable | BLOCKED | Builder generates sidecars; no full deliverable exists to hash |
| Card View/Download/QR/Share and automatic publication | UNVERIFIED (current acceptance) | Existing main implementation/evidence retained; real role/browser/consent/payment parity still pending |
| Canonical membership/finance/admin synchronization | UNVERIFIED | Existing implementation retained; complete lifecycle and role/financial reconciliation not executed |
| Reminder dashboard activation and live counts | UNVERIFIED | Existing protected Member Center surface documented; deployed route, flags, ledger install, visibility/counts and screenshots pending |
| 100% complete but unsubmitted forms | VERIFIED FAIL (source eligibility) | main registrationReminders.ts lines 34, 53, 71 explicitly require completion<100; required ready-to-submit variant is excluded; implementation and tests remain |
| Urdu editable templates/full delivery history | UNVERIFIED | Requested configuration/edit/preview/history acceptance not established; SMTP acceptance must not be reported as delivered |
| Consent/timing/shared attempt cap and suppression | UNVERIFIED (full acceptance) | Existing main safeguards retained; full 240-hour, third-attempt, concurrency and stage-transition matrix pending |
| Original Issue #68 UI/graphics/finance/forms/admin/SEO | UNVERIFIED | Existing work not duplicated; broad current acceptance and independent review incomplete |
| Independent review/current-head CI | BLOCKED until evidence | Old-head successful checks are not updated-head signoff |
| Production release/first scheduled result | BLOCKED | Mandatory restore, review and consolidated approval incomplete; no live job invoked |
| No production change or merge | VERIFIED PASS | Only PR branch preparation; no production action |

## Local verification and limits
- Runtime available: Node 24.20.0 (project targets Node 22). Git and Windows tar available.
- node --test scripts/recovery/status.test.mjs: 6 passed, 0 failed.
- All materialized recovery JavaScript files pass node --check; all three existing PowerShell scripts parse without errors. Syntax parsing is not Windows PowerShell 5.1 runtime installation.
- Direct git clone failed: could not resolve host github.com. Workspace initially contains no repository checkout.
- Docker, psql, pg_dump and pg_restore not found on PATH.
- Synthetic packager execution could not initialize its fixture Git repository: permission denied writing .git/config. No approval bypass attempted; package runtime remains unverified.
- Full app dependency/build tests, age/PGlite suite, actual Windows installation and Docker runtime not executed here. No test PASS fabricated.

## Remaining manual/environment steps, in safe order
1. Supply a complete reviewed checkout on a permitted developer workstation; retain PR #77 as Draft. Run current-head CI, Node 22 recovery tests, full existing app checks and independent diff review.
2. Install reviewed free PostgreSQL 17 clients and a local Linux Docker engine/WSL2 on the designated Windows test machine. Review applicable license and quotas before using optional products; no paid upgrade authorized. Run Check-Docker-Test.cmd, Start-Docker-Test.cmd and Stop-Docker-Test.cmd, preserving health and pg_restore logs.
3. Custodian configures private ACL-protected settings/libpq access, encrypted backup destination/marker and independently escrowed offline age keys. Do not paste credentials into chat or GitHub. Confirm effective production database project privately using Vercel precedence.
4. Take an explicitly authorized current encrypted backup of database, source, required storage and protected configuration inventory. Record independent checksum, production SHA, counts and retention. Restore into isolated PostgreSQL/storage with outbound mail/payments/webhooks disabled. Verify decryption, schema, FKs, representative totals, financial balances, uploads, RLS/roles and application flows; obtain independent reviewer evidence.
5. On the protected permanent kit path, run Install-Weekly.ps1 only after the documented recovery proof. Verify cancel, private ACLs, failed/missing drive, overlapping run, missed-run catchup, Task Scheduler LastTaskResult and first actual receipt. Run node status.mjs; do not confuse archive integrity with restoration.
6. Complete remaining #68 lifecycle/dashboard/template work, including the source-confirmed 100%-unsubmitted gap, without resetting reminder budgets or adding another cron. Run the entire AEA-068 synthetic role/lifecycle acceptance matrix and reconcile any old evidence against current main.
7. From the exact clean reviewed full checkout run node scripts/build-windows-package.mjs OUTPUT_DIRECTORY. Verify the resulting ZIP and nested source/bundle checksums on Windows, extract and test installation. Publish the versioned ZIP and checksum as approved GitHub Release assets; record the actual durable URL. No permanent link is claimed before publication.
8. Rehearse combined reminder SQL on the restored isolated copy. Verify table/trigger/RLS/index/history and rollback; preserve finance records, IDs and prior budgets.
9. Consolidate evidence and seek explicit release approval as the final release gate. Only then apply authorized production sequence with flags disabled, approved SQL, controlled verification, authorized activation and exact serving SHA confirmation. Reuse daily 09:00 PKT job. Wait for first scheduled logs and distinguish SMTP acceptance from confirmed delivery.
10. Close #68 only when every applicable gate passes. Critical failures or unverified critical gates keep release NOT READY.

## Rollback
Before activation retain the encrypted verified backup, independent receipt, source SHA, previous safe deployment and provider/config inventory. On notification failure disable REGISTRATION_REMINDERS_ENABLED, MEMBERSHIP_INTEREST_ENABLED and PROFILE_COMPLETION_REMINDERS_ENABLED; redeploy only with authorization. Preserve ledgers, shared-budget trigger, consent/opt-out and audit history. Do not revert to ungated sender code. Do not reverse finance data to undo code. Remove only the local task/protocol via documented windows.ps1 -Mode Remove if authorized; preserve backups/keys. Restore real data separately only under approved incident procedure.

## Updated branch verification
Implementation commit: 9ce784d279613a93e2d296cceed35fc2b6d00dd6. PR remains Draft, open and unmerged. GitHub confirms mergeable=true; recursive tree comparison preserves every unchanged main file. New-head locked/build, completion, SEO and isolated-ledger checks were in progress when inspected; Vercel Preview Comments succeeded. This report commit does not authorize release. No completed ZIP or durable binary URL is available.

## Latest provider verification, 13 December 2026
This addendum supersedes the older pending baseline statements below where stated. GOV-01/02/05/09/10/11/12.

- PR #77 now has head 9ce784d279613a93e2d296cceed35fc2b6d00dd6, base feaaffb9ee9220c9e15da531b1a7ae4fc580f23a, is mergeable and remains Draft. Its earlier conflict is resolved in that existing revision. No duplicate conflict-resolution commit was made.
- Five checks on that exact head completed successfully: locked invariants/auth/build, synthetic-completion, isolated-profile-ledger, SEO and Vercel Preview Comments. See [exact-head checks](https://github.com/anjumanearaian/anjuman-araian-faisalabad/commit/9ce784d279613a93e2d296cceed35fc2b6d00dd6/checks). These checks do not establish Windows installation, Docker execution, a real production restore, mailbox delivery or independent release signoff.
- Vercel's lookup of the actual custom domain anjumanearaian.org resolves to READY production deployment dpl_7n1LtPePaqr5PwkaNYyxEpnVaESJ at feaaffb9ee9220c9e15da531b1a7ae4fc580f23a. The reported aliases include the apex and www domains. This verifies provider alias metadata, not an authenticated browser acceptance test or actual rollback rehearsal.
- Current project environment metadata was read with decrypt=false. Production SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and EMAIL_FROM keys exist. REGISTRATION_REMINDERS_ENABLED, MEMBERSHIP_INTEREST_ENABLED, VITE_MEMBERSHIP_INTEREST_ENABLED, PROFILE_COMPLETION_REMINDERS_ENABLED and CRON_SECRET keys are absent from the returned list (hiddenProductionEnvCount=0). Secret values were not retrieved. Existing deployment environment snapshots and actual runtime status still require separate controlled verification; current project configuration is not proof of a deployment's historical settings.
- Read-only SQL in connected Supabase project xtbxxqivmzadomabtjzv returned NULL for both public.RegistrationReminderLedger and public.ProfileCompletionReminderLedger and the public.PendingMembershipInterest view. Those objects are absent in this connected database. The live Prisma connection target still needs safe private confirmation; connection precedence remains POSTGRES_PRISMA_URL, POSTGRES_URL, DATABASE_URL. Do not install SQL in a project merely because it is the only connected project.
- A read-only aggregate FormDraft check found the old chat snapshot is not a reliable current send list. Counts are intentionally withheld from this public report. Never treat draft count as consented eligible recipient count. No names, addresses, private form contents or individual records were retrieved.
- Public-schema metadata reports zero unvalidated foreign-key constraints. This narrow catalog check does not certify row reconciliation, financial balances, backup integrity, permissions or restoration.
- Main already imports and renders MembershipNotificationStatus inside AdminMemberCenterPage. Its server endpoint /members/notification-status uses requireWelfareAdmin and private,no-store; it returns aggregate latest outcomes and distinguishes SMTP acceptance from confirmed delivery. The current component exposes only the profile activation flag, not all registration/interest/SMTP/scheduler gates, and has no editable-template/preview/history/manual-follow-up controls. Source presence does not prove authorized browser visibility or full requested acceptance.
- Existing PR #79 contains the notification-tab layout change. It is separate open work and must be reconciled within the consolidated reviewed release rather than duplicated.
- The repository Releases endpoint returned an empty list. No published GitHub Release ZIP or permanent asset URL was verified.
- This turn performed evidence reconciliation only. It did not add feature code, install software, run full app/recovery suites, send mail, change provider configuration or deploy. The next development workstation must implement the remaining source gaps and run the mandatory recovery gates; approval alone cannot substitute for that work.

### Updated acceptance decisions
| Requirement | Current decision |
|---|---|
| PR #77 conflict resolution | VERIFIED PASS for current mergeability metadata; independent diff review still required |
| Exact-head existing CI | VERIFIED PASS at 9ce784d; evidence linked above |
| Domain-to-production SHA | VERIFIED PASS for Vercel provider alias metadata |
| Connected database reminder objects | VERIFIED FAIL: required two ledgers and interest view absent |
| Current project activation configuration | VERIFIED FAIL: required reminder flags and CRON_SECRET absent |
| SMTP key presence | VERIFIED PASS for names only; send and delivery UNVERIFIED |
| Authorized dashboard/full follow-up controls | PARTIALLY COMPLETE at source; production browser acceptance UNVERIFIED |
| Real encrypted backup and isolated restoration | BLOCKED / UNVERIFIED; no recovery certificate exists |
| Published full Windows ZIP/permanent asset | BLOCKED; no Release assets verified |
| Production activation and Issue #68 closure | FAIL / NOT READY |

