# Issue #68 independent integration and regression audit — 22 December 2026

**Audit source:** [main 023ec3d59500823da0c07e4b6810a01f919035cb](https://github.com/anjumanearaian/anjuman-araian-faisalabad/commit/023ec3d59500823da0c07e4b6810a01f919035cb) (merge #144).  
**Overall acceptance: FAIL / BLOCKED.** Historical status API and governance source-level defects remain; full independent runtime acceptance is not established. This is an evidence register, not a release approval. Do not merge or deploy this QA branch until the review and acceptance gates are satisfied.

## Scope and evidence

Read AGENTS.md and docs/MASTER_TECHNICAL_GOVERNANCE.md (GOV-01–15) first. No production database, records, identity numbers, financial transactions, migration, credentials, payments or mail delivery were changed. No production deployment was requested or performed. Issue #68 was **already closed** (completed) in GitHub when fetched; this audit neither closes it nor changes its state. Its body still contains 19 unchecked matrimonial requirements (below). Recommend the authorized owner reopen/track the unresolved gates.

The previous supplied source ZIP is not a valid current checkout: current main was 83 commits ahead of the former reference f0279d2. Direct exact-revision clone was blocked by a TLS certificate-chain error; offline npm ci in an isolated temporary directory could not retrieve zod from the uncached registry (ENOTCACHED). No security control was disabled. Current GitHub source is accessed by the connector. The following **existing** logs are for the exact audited main SHA:

| Check | Result | Evidence |
|---|---|---|
| Locked stability/security | PASS | [Actions job 157611929311](https://github.com/anjumanearaian/anjuman-araian-faisalabad/actions/runs/51047797777/job/157611929311): 24 invariants |
| Authentication | PASS (mock DB/SMTP, actual HTTP/JWT) | same job: 23 auth and 11 verified metadata assertions |
| Payment and office edit | PASS (source/decision unit coverage only) | same job: 17 receipt decisions, 28 office edit assertions; explicitly runtime acceptance pending |
| Production bundle | PASS | same job: Vite built successfully; this is build evidence, not deployment |
| Matrimonial routes and policies | PASS (partial) | same job: 68 admin HTTP assertions with mock DB/SMTP, policy and source suites |
| SEO and existing digital-card browser | PASS (partial) | [Actions job 157611929423](https://github.com/anjumanearaian/anjuman-araian-faisalabad/actions/runs/51047797750/job/157611929423): desktop 1280×900; mobile 390×844; source/media tests |

The new Playwright tests and workflow are PR-only. Syntax-checked locally (Node, Python, YAML), not represented as executed until Actions reports their result. Tests use a real compiled backend and Vercel catch-all adapter, ephemeral local PostgreSQL, synthetic member/office accounts and a mocked email provider. No external payment is made; Finance verifies only a synthetic local payment proof. External browser connections are blocked. Test DB preparation uses Prisma schema + selected actual SQL guards, **not** a complete migration-chain or production clone. No deploy command exists in workflow. External SMTP delivery, Vercel edge routing/preview, complete RLS role coverage and comprehensive migration/restore acceptance remain blocked. Test fixtures deliberately assert expected behavior; failing tests must never be relaxed to obtain a green badge.

## Defects / incomplete requirements (current source line numbers)

| ID | Severity | Evidence and reproduction | Proposed repair / acceptance |
|---|---|---|---|
| I68-01 | High | `backend/routes/members.ts:555–567`: historical status route reads paymentStatus but omits membershipBasis; payment check precedes already-approved no-op. Add historical Patron without payment, then PATCH same member status approved. Current code returns 400 despite approved historical basis. A historical reactivation via ordinary status route also cannot proceed on historical basis. | Use the canonical membership basis/status policy for an idempotent decision; explicit suspension/expiry recovery with audited authorized review, never change finance. Regression: historic payment remains pending and ledger unchanged; standard approval still requires Finance. |
| I68-02 | High | HM-08 is explicitly NOT IN THIS RELEASE in `docs/AEA_068_HISTORICAL_MEMBERS_IMPLEMENTATION.md:42`. `backend/routes/members.ts:1265,1288,1302,1343,1401`; `src/app/pages/AdminMemberCenterPage.tsx:469,475`: historical registry/add/review/bulk are Super Admin only. Sign in with a delegated regional/welfare administrator and inspect tab/API. They cannot execute historical management. | Owner-approved granular capability and regional scope; test in-scope/out-of-scope/forged or stale roles, audit actor and immutable member identity. Do not broaden permissions indiscriminately. |
| I68-03 | High | `backend/routes/members.ts:1384` synthesizes an @anjuman.local email if no email supplied; `backend/lib/membershipCompleteness.ts:16` accepts syntactically valid placeholders; `backend/serverless/memberCard.ts:17–19` uses that check. Historical screen says real email required. With otherwise complete profile and consent, synthetic address passes completeness. | Distinguish absent contact from verified, contactable email; exclude internal placeholder domains from card eligibility and notifications. Preserve original record; regression with placeholder versus valid contact. |
| I68-04 | High | `backend/routes/governance.ts:546–553`: create assignment validates approved status without checking archive state. Member archive leaves a separate isArchived field. Archived approved member can receive a new active assignment. | Guard canonical active approved member inside transaction, including restore/updates; reject archived records and verify both governance/public views. |
| I68-05 | High | `backend/routes/governance.ts:12–18,446–464,525,582–607`: governance change and audit insert are separate; audit exception is swallowed. Reproduce in *disposable* DB with audit insert failure; archive/restore can appear successful without mandatory audit. New unit/assignment creation (418–429,546–570) also omits explicit govAudit call. | Mutation + audit atomic transaction; fail closed if audit cannot be written. Verify creation/update/archive/restore and immutable actor/reason. Do not remove auditing or change existing production history. |
| I68-06 | Medium | `backend/routes/leadership.ts:63–71,117–123`: unauthenticated GET creates default profiles and upserts messages when empty. Reproduce against empty staging by reading these two API routes, compare DB before/after. | Seed only through reviewed installation/authorized admin flow; public GET strictly read-only and safe empty-state. Never introduce placeholder leadership data without institutional approval. |
| I68-07 | Medium | `src/app/components/admin/HistoricalMembersPanel.tsx:92–110`; `backend/routes/members.ts:1293–1330`: bulk candidate selection exposes paymentStatus, offers "Select old-payment Recorded," and excludes online finance submissions. This conflicts with the independent historical membership direction if used as proof of historical origin; financial history must be preserved, not used as membership authority. | Base candidate selection on verified import/provenance and explicit evidence; keep any possible online-payment conflict as separate reconciliation indicator, not eligibility inference. Owner review of mixed historical/online cases; preserve finance records. |

Leadership legacy paths `/president-message` and `/secretary-message` are now explicitly registered at `src/app/routes.ts:98–99` and redirect to the correct sections; this is a **source PASS**, with browser runtime still unverified. The new tests also inventory all declared static paths and same-origin rendered link targets at desktop/mobile sizes, check restricted endpoints, use real auth, create an independently approved historical Patron in the UI, update its profile, upload private documents, check card privacy/QR, check governance role propagation, test API idempotency/duplicate safety, register ordinary membership via mocked OTP and synthetic finance verification. They do not purport to click every possible state-changing button, exercise every dynamic record/route, scan QR on a physical device, or verify every business/matrimonial service and permission combination.

## GOV-01–15 acceptance register

| Rule | Status | Reason |
|---|---|---|
| GOV-01 Authority/preservation | PASS for audit conduct; release BLOCKED | read-only production and branch-only QA; no production rollback |
| GOV-02 Baseline/architecture | PARTIAL | exact SHA verified; local exact checkout blocked |
| GOV-03 Forms/accounts/profiles | BLOCKED | current auth checks PASS; real E2E unverified; HM-08 |
| GOV-04 Finance/accounting | BLOCKED | current source checks PASS; must execute actual pipeline and prevent historical finance dependence |
| GOV-05 DB/integrations | FAIL/BLOCKED | audit/archived assignment source gaps; selected DB guards, full migration and relationships unverified |
| GOV-06 Search/profiling | BLOCKED | full query/filter/export and profile completeness matrix unverified |
| GOV-07 Technical SEO | PASS existing targeted tests; broader BLOCKED | current SEO job green; competition/search performance beyond scope |
| GOV-08 AI search/future readiness | BLOCKED | no complete AI discovery/security acceptance evidence |
| GOV-09 Security/privacy/performance | FAIL/BLOCKED | placeholder email card completeness and governance audit gap; full RLS, performance and role matrix pending |
| GOV-10 AI agents/schedules | BLOCKED | separate independent reviewer and automation evidence pending; no actual email/automation triggered |
| GOV-11 QA/release gates | BLOCKED | new PR tests not yet independently approved/executed, no release |
| GOV-12 Evidence/registers | PARTIAL | linked exact revision Actions logs and defect register; new JUnit evidence pending |
| GOV-13 Enforcement/change control | PASS for audit conduct | test-only branch, no direct main modification, no production deployment |
| GOV-14 Membership/finance/card | FAIL/BLOCKED | I68-01, I68-03; actual end-to-end QR/card and membership acceptance pending |
| GOV-15 Identity/authorized office entry | BLOCKED | complete staff/account scopes, private document/identity alerts and migration acceptance pending |

## Issue #68 outstanding acceptance

The issue body's 19 unchecked items are grouped below, not assumed complete despite its closed state:
- six-step mobile Urdu/English wizard with save/resume, candidate vs representative consent, optional family/wellbeing/privacy separation, preferences and two references;
- explicit Pay Now/Later, Finance/Admin separation, quoted fees and obligations, correct partial payments, no waived charge, debt closure exception; notification and retry;
- bilingual preview and versioned correction, role-specific affidavit, candidate approval and consent, controlled lawyer referral, channel-specific share/revocation;
- both payment paths, manual profiles, legacy review, all permission denials, mobile resume and export/revocation end-to-end and production acceptance **only after authorized release**.

## Release decision

Do not treat a successful build, source guard or prior ticket closure as complete E2E. Independent review, new Actions job logs, full migration rehearsal, synthetic positive/negative scenarios, all scoped admin roles, public projection and real desktop/mobile verification are required. No production action, broad security bypass, or manual edits to live member/finance records are authorized by this audit.
