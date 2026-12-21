# AEA-IMPLEMENT-001 · [Issue 68](https://github.com/anjumanearaian/anjuman-araian-faisalabad/issues/68)

2026-12-12 03:51 UTC · Local Cloud build · PARTIALLY COMPLETE · NOT READY

## GOV-01–03, GOV-05–06, GOV-09 · Source inventory and decisions

Base 8bf4a93 includes #62 (exports), #64 (browser/image work), #66 (reminders) and #67 (governance). No open PRs or additional issue comments appeared in the initial GitHub searches. No production records, credentials or external payment services were used.

| Surface | Source contract and review path | Remaining evidence |
|---|---|---|
| Registration and profile | /member/register → forms/membership and members/register → AuthUser.id → FormDraft(authUserId, formType) and Member.authUserId (unique). Member.id stays separate. /member/portal and /admin/members use member corrections. | Historical rows and production schema unverified. No identity merges or backfills. |
| Renewal | Existing expired-member approval in members.ts and Finance verification. | No standalone renewal draft route found. Confirm desired applicant flow. |
| Business | /business/submit uses local fallback and account draft business. Business submissions have their own IDs. | A new submission can reuse the account draft slot. Do not infer ownership from a name or email. |
| Matrimonial | /matrimonial/new and editing use matrimonial:new and matrimonial:profileId. Final records and consent live in the matrimonial module. | Legacy unkeyed records require owner review. Verify resubmission and multi-profile history on staging. |
| Contact, events, overseas, committees | /contact and messages API, /events, /overseas, governance assignments and /admin/operations. | Distinct from FormDraft. No approved committee-to-form grants provided. |
| Education/scholarship, medical/welfare, donations, employment | No dedicated draft types found in formDrafts.ts. services.ts links welfare to news. | Product owner must confirm missing workflows and fields before new modules per GOV-03. |
| Admin | /admin/forms → /forms/admin/all?page=1 with optional cursor. 50 rows plus continuation, legacy array without page. Review fields are allowlisted. /admin/members → PATCH, status, audit. | Approvals require cleared payment. MemberAuditLog and archive columns must exist. Removing dependents needs separate review. Historical missing timestamps are not backfilled. |

Server authorization uses the existing role names. Admin and super_admin handle bulk imports/exports. welfare_manager retains review, member correction and payment-gated approval. Super admin retains archive, member history and role administration. Finance secretaries and assistants can read finance reports. Content and matrimonial managers have no general draft or export grant. No new committee rights. Confirm this least-privilege interpretation with the owner before merge.

New private document categories use StoredFile and authenticated reads. Member uploads carry an account suffix in category. Legacy files lacking owner metadata and staff-uploaded private files are restricted to the applicable staff. Verify legacy owner access before release. Existing external Blob URLs and ambiguous historic member-document categories need a separate storage audit. No files were relocated. The API omits credentials and upload fields from form review. Existing immutable audit snapshots stay in place. Confirm access to historic snapshots at the database layer.

## GOV-04 · Finance

Registration now writes the member and submitted snapshot once in the same transaction. When the payment queue exists, registration also records pending evidence under its existing unique source key. Missing queues require schema review. Member.id links membership PaymentSubmission.sourceRecordId to the latest queue submission. Review dates are distinct from form submission. Payment proof review and posting remain separate from charts. The date range on /admin/finance applies only to the posted ledger chart, inclusive in Pakistan time. The existing custody comparison and all-time summary remain separate. Decimal accumulation cannot recover precision already lost in legacy Float columns. No statement, opening balance, or reconciliation sign-off was available.

## GOV-07–08, GOV-10–13 · Verification and release register

Evidence at this change set. Implementer ran local Node 24, Prisma 5.22, PostgreSQL 19 beta and headless Chromium. CI uses Node 22. No job, crawler, policy or deployment settings changed.

- VERIFIED PASS locally before and after changes — npm run verify:locked (24 invariants, 19 auth assertions, payment settings, backend types, Vite and SEO generation). Build warns about large chunks.
- VERIFIED PASS — node tests/technical-seo-regression.mjs (22 public routes), node tests/member-export-lazy.mjs.
- VERIFIED PASS — tests/issue68-integration.cjs uses real Express HTTP, mocked email and disposable PostgreSQL. Includes role denials and revocation, upload isolation, 502 records, immutable submitted membership, family rollback, audit attribution, one pending payment without ledger posting, simulated cleared-member approval and receipt, payment timestamps, posted totals and calendar boundaries. Reproduce after compilation with an empty local fixture cluster, Prisma schema from migrate diff --from-empty, then the 20260913 immutable audit guards and payment verification queue SQL in that order. Set ISSUE68_FIXTURE_URL to postgresql://fixture@localhost:56681/postgres?host=/tmp/pg68. Never point at shared data.
- VERIFIED PASS — python tests/issue68-browser.py after build, Playwright Chromium at 375 and 1366 CSS pixels with synthetic API responses. Checks read-only review, date filter empty state and reduced-motion carousel. Existing settings and imagery retained. No new approved image originals supplied.
- VERIFIED FAIL — npm run check. Frontend tsc reports the same 91 diagnostics as an isolated source copy of 8bf4a93 after normalizing line offsets. Includes missing legacy governance exports. npm audit --omit=dev reported four high findings in the Vercel Blob/Zod dependency chain and zero critical. Dependency owner to review compatible fixes.
- UNVERIFIED — independent review, deployed Vercel adapters, production schema and legacy file compatibility, full keyboard/navigation and multilingual search checks, delivery jobs, financial reconciliation, live SEO, backup/restore and production smoke tests. QA, database/security, finance and release owners must verify applicable gates. No authorization to release.

Rollback before release by leaving main unchanged. After an authorized rollout, disable affected writes, preserve new rows and private files, and review a revert against 8bf4a93. Retain the private file access guard even during rollback because older code can serve new private categories publicly. Validate archived records, role denials, draft reads, audit rows and finance totals on a restored staging copy before resuming. No reverse migration is needed. Keep #68 open.

## Follow-up on 431ce18 · 2026-12-12 04:45 UTC

GOV-01–06, GOV-09–13 · Implementer · Local Cloud · PARTIALLY COMPLETE

- The four high production audit findings shared one nested dependency. A scoped npm override resolves @vercel/cli-config to the application's Zod version (locked 4.6.7). Clean npm ci, npm ls zod, Blob module import and npm audit --omit=dev verified a single version and zero reported findings. Recheck the override when upgrading Vercel packages. No external storage write was tested.
- npm run check now passes including frontend and backend TypeScript. Previously 91 errors. No compiler exclusions or relaxed options. Four historical screens have no imports from the active route graph. They use their original pre-16d2974 client contracts under src/app/lib/legacy. These pages remain unrouted and their former endpoints are not restored. Review backend compatibility before considering reactivation.
- Member portal → /matrimonial/published → Express → approved, unarchived Member → linked AuthUser → consented, active, paid and portal-enabled candidate records. The directory omits photos and contact fields and respects hidden city settings. One eligible owned profile permits a request. Multiple profiles require choosing on /matrimonial/matches. No automatic identity linking. The client requests up to 100 directory profiles.
- Profile approval no longer creates a separate fixed-amount revenue record or implies payment clearance. Save new profiles pending and verify proof through Finance before approval. Confirm staging has the payment queue and consent migrations before release.
- Reproduce the integration suite above with the additional 20260914_matrimonial_matching_privacy_v2 migration in the disposable fixture cluster. Synthetic tests cover owner and nonowner access, hidden data, both token types, duplicate requests, pending admin review and a denied attempt to change payment clearance during approval. Browser fixtures cover the requester and target IDs and pending state.
- Independent QA, business owner review of legacy consent and payment states, authenticated staging and release approval remain outstanding. No production operations. To roll back this follow-up before release leave main unchanged. If already released, preserve the private directory and Finance checks, disable the affected UI and review a targeted revert against 431ce18. No schema rollback or record deletion is required.

## AEA-068 Historical Members Release 1 | 21 December 2026
Implements Master Policy PR #117 with an independent `membershipBasis` and `HistoricalMembership` evidence record; finance guard untouched (verified byte-identical). Add Historical Member, Review Historical Membership (approve/return), card/QR eligibility without payment value, suspended/expired/deceased/inactive/archived never restored. Tests: 38/38 database guard on PostgreSQL 17 with live production functions, 9/9 policy unit, full repository regression identical to main. Not released: production migration, deployment and owner acceptance pending. Details: docs/AEA_068_HISTORICAL_MEMBERS_IMPLEMENTATION.md.
