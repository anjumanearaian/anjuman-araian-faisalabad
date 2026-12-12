# Issue 68 implementation and release evidence
Date: 2026-12-12. GOV-01/02/03/04/05/09/10/11/12/13.
Status: PARTIALLY COMPLETE, NOT READY for production. References #68; does not close it.

## Baseline and preservation
Read AGENTS.md and docs/MASTER_TECHNICAL_GOVERNANCE.md before implementation.
Initial main: 28ab2abdab46e6c5b8107aa8ff4c491c66bd832d, merged PR #72.
Updated baseline: 12f994f3fe893aeeb6aa365e28b1c1c43d39ee2b, merged PR #73 during work.
Retain PR #72 registry refresh, stable ordering, cache prevention and mismatch checks.
Retain PR #73 registry navigation and birthday notification claims.
No production record changes, migrations, deployments, secrets or real applicant emails authorized/executed by this work.

## Requirement and dependency inventory
| Requirement | Existing implementation / change | Verification |
|---|---|---|
| Public View, Download, QR, Share | MemberDirectory links approved public cards to existing server-rendered verification page; memberCard.ts plus memberCardQr.ts; public/member-executive-card.js and CSS provide PNG, PDF, QR and sharing. Reused, not duplicated. | Source inspected; synthetic eligibility/projection test passes. Real mobile/desktop actions pending. |
| Automatic publication / withdrawal | Directory and exact-code verification use cardAllowed. Added canonical private completeness predicate for name, address, phone, email, CNIC, current front/back CNIC document references, calendar DOB and existing finance-cleared payment statuses. Existing approval, archive, adult DOB, code and visibility remain required. Evaluated on reads, no second approval or stored publication flag added. | Synthetic matrix passes. Staging finance/category/exemption and consent provenance review pending. |
| Incomplete approved profiles | Added private missing-field labels to authorized admin list and owner /me response, portal notice and admin readiness. New bounded runner, manual ledger, opt-out preference and existing daily job integration. | Disabled unless PROFILE_COMPLETION_REMINDERS_ENABLED=true and ledger/SMTP present. Mock tests pass. Actual installation/delivery pending. |
| Unsubmitted saved registration | Existing registrationReminders.ts, ten-day cutoff, verified email, submitted/member suppression, durable RegistrationReminderLedger, guide attachment and existing daily job. | Preserved. Existing regression requested in CI; live scheduling/ledger evidence pending. |
| Interested person with no form | AuthUser sign-in also supports other services. No verified membership-interest/consent contract was found in inspected AuthUser, FormDraft and Message routes. Signing in alone is insufficient evidence of membership interest. | BLOCKED: identify approved interest source and consent mapping before sending. No guessed recipients or live bulk sends. |
| Central membership / finance / DB / API / admin | Existing canonical Member.id, linked FormDraft/authUserId, PaymentSubmission sourceKey and finance review remain authoritative. No duplicated member/finance entity or financial edits. Read-time publication observes current paymentStatus. | Source inspected. Staging reconciliation, concurrent admin edits and finance triggers remain unverified. |
| Email/completion dashboard | Protected /members/notification-status exposes aggregate latest ledger outcomes and membership draft status counts, mounted in AdminMemberCenter. No recipient addresses/draft data. Profile opt-out preference requires current welfare/admin role with audit. | Route guards inspected; aggregate browser/role tests pending. Counts are latest outcomes, not full delivery history. |
| Email evidence | sendEmail now verifies target recipient in SMTP accepted response. Rejection returns false. Message ID/status returned; never claims inbox delivery. | Mock acceptance/rejection tests pass. SMTP credentials, provider event/webhook and controlled inbox receipt not verified. |
| Original Issue 68 UI, finance charts, forms, admin roles | Existing homepage, governance, finance, forms and permission routes inspected as context; this PR changes membership completeness/notification surfaces only. | Remaining acceptance of original broader UI, ledger/date-filter totals, saved/submitted detail/correction flows and all committee roles requires staging/independent QA. No completion claim. |
| Database integrity, privacy, permissions | Additive server-only reminder table references Member.id, RLS/revokes, no production migration; directory excludes newly loaded private fields from response. | Mock projection and guard checks pass. Real PostgreSQL concurrency/RLS/backup restore unverified. |

## Job registry delta
Reuse existing /api/automation/daily-membership; no new scheduler.
Profile completion owner: membership administration. Frequency: existing daily job (04:00 UTC / 09:00 Asia/Karachi).
Enable control: PROFILE_COMPLETION_REMINDERS_ENABLED=true, default disabled.
Dependencies: matching verified AuthUser.email + Member.email, approved non-archived Member, SMTP, installed ProfileCompletionReminderLedger.
Maximum eight candidate checks per invocation, ten-day cooldown. Member-row lock and conditional upsert serialize claims.
Recheck eligibility and opt-out before send. Persist claim before SMTP, retain ambiguous outcome to suppress immediate replay.
Do not reset claims to retry ambiguous deliveries. Office can stop reminders with protected preference endpoint.
Complete candidates rotate out for ten days; large membership populations may need a reviewed cursor/throughput adjustment.
Existing cron execution time budget can defer reminders; production scheduler runtime/capacity must be verified.

## Tests and evidence
Local Node v24.20.0: node tests/issue68-completion.cjs exits 0.
Behavioral fixtures: each mandatory field, valid/invalid date, cleared/unverified payment, pending/expired/archive/age/consent withdrawal, private public-card projection, SMTP accepted/rejected/wrong-recipient responses, disabled/schema/SMTP/time gates, competing claims, completion/opt-out recheck and ambiguous failure suppression.
These mocks do not establish actual PostgreSQL concurrency, SMTP delivery, browser rendering or production behavior.
New PR workflow requests synthetic suite, npm check, verify:locked, executive-card, readiness, registration reminders and issue68 integration suites.
Existing CI gates are retained.
Local git clone and npm registry lookup failed ENOTFOUND (github.com and registry.npmjs.org). Full local dependency build unavailable. Connected GitHub API used for source and branch work.
CI exact-head results must be read before release. See PR checks for current results.

## Release blockers and authorization
1. Independent review and exact-head critical CI; no automatic merge.
2. Isolated staging URL/database and synthetic role accounts, finance/category/exemption rules and consent provenance review.
3. Rehearse additive SQL and role restrictions, member/finance/draft consistency, backup restore and rollback.
4. Real phone/desktop browser tests for directory-to-card, QR decoding, PNG/PDF/share and protected dashboard/portal.
5. Controlled test-mailbox SMTP submission and inbox evidence; provider failure/bounce/delivery correlation. SMTP acceptance alone is insufficient.
6. Identify consent-aware membership-interest records for applicants with no draft; implement/verify that source integration.
7. Verify actual deployed backend/database versions and existing scheduler/registration ledger before enabling.
8. Verify all original Issue 68 requirements separately; do not close #68 on this incremental source change.
9. Explicit production migration/deployment and live notification activation authorization required by GOV-01/11. This task authorizes preparation, not production deployment.

## Rollback
Before release keep feature disabled, verify backup restore and retain pre-release deployment reference.
If notifications misbehave, set PROFILE_COMPLETION_REMINDERS_ENABLED=false first. Disable existing daily job only with separate release-owner decision because it handles renewals/birthdays too.
Revert this PR's application commit and restore previous verified deployment after authorization.
Keep ProfileCompletionReminderLedger, RegistrationReminderLedger and audit history; do not drop ledgers or reset timestamps. Retaining claims prevents duplicate sends after rollback/re-enable.
Do not reverse or delete historical member/finance records. No membership/finance mutation is introduced by this change.
Public completeness enforcement disappears on code rollback: review this privacy consequence before approving rollback, and preserve restrictive visibility for affected records through an authorized plan.
