# AEA-068 Historical Members — Implementation (Release 1)

**Issue #68 · implements Master Policy PR #117 · GOV-01/02/03/05/09/11/12/14/15/16 (proposed) · 21 December 2026**
**Status:** source + tests on branch `feat/aea-068-historical-membership-basis`. **Not applied to production** until the migration and deployment are approved.

## خلاصہ

- تاریخی ممبرشپ اب ایک **الگ انتظامی بنیاد** (`membershipBasis = historical`) ہے۔ اس کا Payment Status، فیس، رسید یا Finance Approval سے کوئی تعلق نہیں۔
- **Add Historical Member**: وہ پرانا رکن جو CSV/ڈیٹابیس میں نہیں، شواہد کے ساتھ شامل کیا جا سکتا ہے۔ ڈپلیکیٹ کی صورت میں اصل ریکارڈ کھولنے کا کہا جاتا ہے۔
- **Review Historical Membership**: پہلے سے موجود رکن (قادری، صابری صاحب سمیت) کا اصل ریکارڈ، نمبر، دستاویزات اور مالیاتی تاریخ جوں کی توں رکھ کر اسے Approved تاریخی رکن قرار دیا جاتا ہے۔
- Suspended، Expired، Deceased، Inactive اور Archived ریکارڈ اس راستے سے بحال **نہیں** ہوتے۔
- منظور شدہ تاریخی رکن کو کارڈ، QR، پورٹل اور اپنے اصل زمرے (Annual / Life / Patron / Overseas) کی تمام سہولیات بغیر کسی مالی شرط کے ملتی ہیں؛ شناخت، رضامندی اور پروفائل کی تکمیل کے عام قواعد برقرار ہیں۔
- فنانس کا ڈیٹابیس گارڈ **بالکل تبدیل نہیں** کیا گیا (ٹیسٹ سے تصدیق شدہ)۔

## Why this design (and why not the earlier payment-status approach)

Read-only production check on 21 Dec 2026: the live finance guard is still the 20260913 version (fingerprint `7b607120bf3a1f257447dd387396e110`); none of the December payment-based recovery migrations (#110 and successors) were applied. Those approaches all tried to make historical members "Recorded" in `paymentStatus`, which needed changes to the finance guard. The Master Policy (§3.1, §4, HM-02) forbids using that field as historical membership authority. Release 1 therefore leaves every finance function, trigger and record untouched and adds a separate, audited membership basis.

## What changed

| Layer | Change |
|---|---|
| Database (additive) | `Member.membershipBasis` (`standard`/`historical`, default `standard`); table `HistoricalMembership` (evidence source, reference, optional original date, review state, reviewer, version; RLS on, no Data API access); triggers `trg_member_historical_basis_guard` and `trg_member_historical_basis_insert_guard`. No row updates. |
| DB guard rules | Basis becomes `historical` only when: an **approved** `HistoricalMembership` row exists; a same-transaction audit event `historical_membership_approved` by an Admin whose **current** role is `super_admin` with note ≥ 10; prior status pending/rejected/approved; not archived; Member No, CNIC, category, payment status and payment proof unchanged in that update. Direct insert as historical is refused. Withdrawal needs its own Super Admin audit event. |
| Eligibility | `missingMembershipFields()` (cards, QR, portal, reminders, admin list): historical basis satisfies membership verification; all identity/consent/completeness checks unchanged. Standard members unchanged. |
| API | `GET /api/members/historical` (registry + counts), `POST /api/members/historical` (add absent member, duplicate-safe, optional immediate approval in one transaction), `POST /api/members/:id/historical-review` (approve / return for correction). Super Admin only; Serializable transactions; reason codes `DUPLICATE_MEMBER`, `HISTORICAL_EVIDENCE_REQUIRED`, `STATUS_NOT_ELIGIBLE`, `STALE_RECORD`, `OUT_OF_SCOPE`. |
| Profile edits | For historical members `PATCH /api/members/:id` ignores payment status and payment proof, so an upload can never start a Finance submission. |
| UI | Admin › Members › **Historical Members** tab (Add Historical Member form, registry, review); row action **Review Historical Membership**; edit form shows "Membership basis · Historical (no finance fields)" and hides the payment-proof upload. The older *Historical Payment Register* tab is kept unchanged for audit continuity. |

Files: `backend/prisma/migrations/20261221170000_historical_membership_basis/migration.sql`, `backend/prisma/schema.prisma`, `backend/lib/historicalMembershipPolicy.ts`, `backend/lib/membershipCompleteness.ts`, `backend/routes/members.ts`, `backend/serverless/memberCard.ts`, `backend/serverless/profileCompletionReminders.ts`, `src/app/components/admin/HistoricalMembersPanel.tsx`, `src/app/components/admin/MemberDocumentsUpload.tsx`, `src/app/lib/memberStore.ts`, `src/app/lib/memberOfficeEdit.ts`, `src/app/pages/AdminMemberCenterPage.tsx`, rollback `docs/database/ROLLBACK_20261221_historical_membership_basis.sql`.

## Acceptance status (Master Policy §10)

| ID | Status | Evidence / note |
|---|---|---|
| HM-01 | Partly | Add Historical Member with duplicate checks (incl. archived). Restricted reconciliation report against the original register remains an office task. |
| HM-02 | VERIFIED (source/DB test) | No financial field in form/API; finance functions byte-identical; payment status, proof and submissions unchanged after approval. |
| HM-03 | VERIFIED (source/DB test) | Profile edit on historical member saves; existing office-edit suite 28/28. |
| HM-04 | VERIFIED (DB test) | Member No/CNIC/category change refused in the same transition; duplicate refusal; immutable audit. |
| HM-05 | VERIFIED (DB + unit test) | Suspended/expired/deceased/inactive/archived refused; no audit, admin, finance or forged role refused; stale audit refused. |
| HM-06/07 | Source verified | Shared eligibility function used by card, QR, portal, admin list. Live paired comparison pending production. |
| HM-08 | NOT IN THIS RELEASE | Regional/module delegation needs owner-approved grant mapping; Super Admin only for now. |
| HM-09 | VERIFIED (regression) | All 46 repository test files: identical results to `main` (new test added, one test's import map updated). Frontend build passes. |
| HM-10 | Partly | Forward migration and guard rollback tested on PostgreSQL 17 with live functions; production backup restore evidence as per release gate. |
| HM-11 | UNVERIFIED | Requires production migration, deployment and owner acceptance. |

Tests: `tests/historical-membership-basis-pglite.mjs` (38/38), `tests/historical-membership-policy.cjs` (9/9).

## Release order (each step needs explicit approval)

1. Confirm backup (21 Dec encrypted archive verified).
2. Apply migration `historical_membership_basis` to Supabase `xtbxxqivmzadomabtjzv` — **before** the code (the new code reads `membershipBasis`).
3. Read-only verify: column + table + triggers present; Member status/payment counts, PaymentSubmission and FinanceTransaction counts unchanged; finance guard fingerprint still `7b607120…`.
4. Merge the PR → Vercel production deployment.
5. Super Admin acceptance on the live site: review one imported member (e.g. ARA-2026-00035) → Approved historical; add one genuinely absent member; open card/QR; confirm finance totals unchanged.
6. Rollback: revert the deployment; run step 1 of the rollback SQL (guards only). Recognized records and audit stay.
