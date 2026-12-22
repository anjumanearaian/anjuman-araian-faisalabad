# Matrimonial Services 2.0 — Consolidated Requirements Register

Anjuman-e-Araian Faisalabad (Registered) · Version 1.0 · 22 Dec 2026 · GOV-01/02/03/04/05/09/11/12/13

Source: owner's *Matrimonial Services 2.0 Consolidated Master Plan* (22 Dec 2026), merged with earlier owner decisions (AEA-MAT-02/03, Issue #68) and the existing system. Evidence is from source code on `main` (8368cfb) plus PRs #124 → #125 → this PR (stacked), and from **read-only** production database checks on 22 Dec 2026 (counts and catalog only; no personal data read).

Status key: **VERIFIED** implemented and tested · **IMPLEMENTED-UNVERIFIED** present, not independently tested · **PARTIAL** · **MISSING** · **NEEDS-APPROVAL** organizational decision required · **NEEDS-LEGAL** qualified legal review required.

No item below is a claim of formal compliance or certification with any standard (OWASP, ISO, NIST, WCAG, PCI). Standards are used as guidance only (Plan §2/§3).

## 1. Summary

| Area | Status | Main gaps |
|---|---|---|
| Preservation (§2) | VERIFIED | None found; all changes additive. |
| Account classification (§4) | PARTIAL | Member vs non-member exists; no separate "Independent Service Account" identifier or nationwide category. |
| Adult eligibility & safeguarding (§5) | PARTIAL | Adult and self-consent gates exist; concern reporting added in this PR; appeal flow and guardian delegation missing. |
| Affidavit (§6) | PARTIAL / NEEDS-LEGAL | Versioned affidavit added (#125); impersonation, harassment and withdrawal clauses and legal review pending. |
| Authentication (§7) | PARTIAL | No admin MFA; 7 Vercel secrets stored "readable"; no custom firewall rules. |
| Privacy (§8) | PARTIAL | Mutual-interest release, card filtering and CNIC isolation verified; retention schedule and deletion procedure missing. |
| Verification outcomes (§9) | PARTIAL | Scoped wording fixed in this PR; separate legal-review outcome missing. |
| Legal department (§10) | PARTIAL / NEEDS-APPROVAL | Lawyer directory and legal-service states exist; document-verification case file missing. |
| References (§11) | VERIFIED (this PR) | Outcome recording added; reference-contact consent is office-confirmed, not candidate-signed. |
| Certificates (§12) | MISSING / NEEDS-LEGAL | No verification certificate or QR for matrimonial checks. |
| Finance (§13/§14) | PARTIAL | Fee policy, free period, compulsory switch done; refunds, discount authorization form and separate service ledger missing. |
| Approvals (§15) | PARTIAL | pending/approved/rejected and verification states; no explicit Correction-required, Suspended or Appeal states. |
| Form registry (§16) | MISSING | 30 forms listed; about 11 have an equivalent today (see §4 below). |
| Dashboards (§17) | PARTIAL / NEEDS-APPROVAL | No General Secretary, Legal Officer, Safeguarding Officer or Auditor roles. |
| Communications (§18) | PARTIAL | Consent-based WhatsApp/Facebook card sharing (#125); written publication policy missing. |
| Notifications (§19) | PARTIAL | Email with no sensitive previews; no in-app inbox or preferences. |
| UX & accessibility (§20) | PARTIAL | Larger form text (#125); no axe/Lighthouse audit yet; Urdu RTL only on selected screens. |
| Database (§21) | PARTIAL | 43/45 tables RLS; 2 finance tables without RLS; 2 functions with mutable search_path. |
| Ratings & complaints (§22) | PARTIAL (this PR) | Concern reporting and review added; private service rating missing. |
| Closure & withdrawal (§23) | PARTIAL (this PR) | Pause and withdraw added (never payment-gated); data-deletion request and retention missing. |
| Backup (§24) | PARTIAL | Encrypted one-click backup and isolated restore built (#122 merged, #123 open); RPO/RTO and selective recovery pending. |
| Testing (§25/§26) | PARTIAL | Unit, router and PGlite tests; no Playwright e2e, axe or social testing yet. |
| Production (§29/§30) | NOT READY | Explicit deployment authorization and acceptance pending. |

## 2. Detailed register

| ID | Requirement (Plan §) | Status | Evidence | Gap / risk | Action | Approval |
|---|---|---|---|---|---|---|
| M2-PRES-01 | Preserve members, historical, patrons, cards, QR, finance, receipts, PDFs, backups (§2) | VERIFIED | All matrimonial PRs touch only matrimonial and backup modules; existing tests pass | — | Keep additive-only rule | — |
| M2-ACC-01 | Existing member vs independent service account (§4) | PARTIAL | `applicantType`, `linkedMemberForUser`, member/non-member rates | No distinct service-account identifier or nationwide label | Add `accountCategory` (member / service) without converting anyone | NEEDS-APPROVAL |
| M2-AGE-01 | Adult-only eligibility (§5) | VERIFIED | `isAdultCandidateAge`, `recordedAdultSelfConsent`, matching gate; consent-gate tests | Age is self-declared until CNIC review | Office checks CNIC date of birth at identity review | — |
| M2-REP-01 | Representative submission keeps the adult's control (§3, §5) | PARTIAL | Family submissions blocked unless self; legacy consent flow | No guardian → candidate confirmation flow | Build F05 Authorized Representative Consent | NEEDS-APPROVAL |
| M2-SAFE-01 | Reporting, suspension, investigation (§5, §22) | VERIFIED (this PR) | `POST/GET/PATCH /matrimonial/concerns`; `matrimonial-safeguards-http` (33 checks) | No appeal workflow; no dedicated safeguarding role | Add appeal (F22) and Safeguarding Officer role | NEEDS-APPROVAL |
| M2-AFF-01 | Versioned affidavit with acceptance record (§6) | VERIFIED | `matrimonialAffidavit.ts` (AEA-HALF-1), server-required `declaration.affidavit`, identical-text test | Missing clauses: impersonation, harassment, consent withdrawal, institutional limits | Add clauses as AEA-HALF-2 after legal review | NEEDS-LEGAL |
| M2-AUTH-01 | Server-side role authorization (§7) | VERIFIED | `requireRoles` + `hasCurrentRole` (revoked roles fail); router tests | — | — | — |
| M2-AUTH-02 | Administrative MFA (§7) | MISSING | No TOTP/2FA in `routes/auth.ts` | Admin password theft gives full access | Add TOTP for super_admin, admin and finance roles | Recommended |
| M2-AUTH-03 | Rate limiting / bot protection (§7) | PARTIAL | `apiLimiter` 100/min, `loginLimiter`; Vercel default firewall only | No WAF rules for login, OTP or upload | Vercel firewall rules + BotID on login/OTP | Recommended |
| M2-AUTH-04 | Secure environment variables (§7) | PARTIAL | Vercel reports 7 "readable-secret" values (DB URLs and password, Supabase JWT, secret and service keys) | Visible to any team member | Owner re-saves them as Sensitive | Owner action |
| M2-PRIV-01 | No confidential data via public APIs, SEO or storage (§8) | VERIFIED | Anonymised matches; `basicCard` strips contact-like text; `/rishta/*` noindex + no-store; card tests | — | — | — |
| M2-PRIV-02 | Field-level protection of photos, CNIC, contacts, family (§8) | VERIFIED | Private-file owner/admin checks; CNIC category; family data only in admin/owner views | Photo third option (verified members) not built | Implement with private-file authorization change | — |
| M2-PRIV-03 | Retention schedule and secure deletion (§8, §23) | MISSING | No retention policy or deletion job | Data kept indefinitely | Draft retention policy; F27 deletion request | NEEDS-APPROVAL + NEEDS-LEGAL |
| M2-VER-01 | Separate, scoped verification outcomes (§4, §9) | PARTIAL | `scopedVerificationLabel`, verification states, reference outcomes (this PR) | No "documents reviewed by legal department" outcome | Add a legal-review outcome with scope, date, reviewer, limitations | NEEDS-APPROVAL |
| M2-LEG-01 | Legal document-verification case file (§10) | PARTIAL | `legalDirectory.ts` (two-admin verified lawyers), `legalServiceReview.ts` states | No case ID, assigned officer, scope, findings or sign-off record | Build F11/F12 on the audit log, need-to-know access | NEEDS-APPROVAL |
| M2-REF-01 | Two references with evidence-based outcomes (§11) | VERIFIED (this PR) | Intake 2–8 references; `POST /:id/references/:i/check` (verified / partially / unable / discrepancy), history, consent confirmation | Reference-contact consent is office-confirmed | Add candidate consent checkbox for reference contact in the form | — |
| M2-CERT-01 | Scope-limited verification certificate with QR (§12) | MISSING | — | — | Design after legal wording is approved | NEEDS-LEGAL |
| M2-FIN-01 | Free campaign / member / standard fees (§6, §13) | VERIFIED | Fee policy with 0, free-until date, two-officer approval; PGlite test (#124) | — | — | — |
| M2-FIN-02 | Compulsory fee gate with Finance verification (§13) | VERIFIED | `mandatoryFeeOutstanding`; router tests (#125) | — | — | — |
| M2-FIN-03 | Refunds, discount authorization, waiver forms (§13, §14) | MISSING | Per-case revision is audited, but has no form | — | F17 / F19 workflows | NEEDS-APPROVAL |
| M2-FIN-04 | Separate accounting classification for service income (§13) | PARTIAL | `PaymentSubmission.sourceType='matrimonial'` | No separate ledger head confirmed | Finance to confirm ledger head | NEEDS-APPROVAL |
| M2-FIN-05 | Privacy rights not conditional on payment (§6, §14, §23) | VERIFIED (this PR) | Pause / withdraw / report never read payment; test asserts `paymentChecked:false` | Case closure still needs due = 0 or a Super Admin reason | Keep as a finance closure only; never blocks withdrawal | — |
| M2-APR-01 | Workflow states incl. correction, suspended, appeal (§15) | PARTIAL | Status, verification states, office processing | No explicit Correction-required, Suspended or Appeal states | Add states additively | NEEDS-APPROVAL |
| M2-FORM-01 | Central form registry (§16) | MISSING | See §4 | — | `docs/MATRIMONIAL_FORM_REGISTRY.md` + code constants | — |
| M2-DASH-01 | Role dashboards incl. General Secretary, Legal, Safeguarding, Auditor (§17) | PARTIAL | Roles: super_admin, admin, content, welfare, matrimonial, finance (2 accounts in use) | Roles missing | Add roles with least privilege | NEEDS-APPROVAL |
| M2-COMM-01 | Safe institutional sharing and consent (§18) | PARTIAL | `shareGroup` consent, card link, WhatsApp/Facebook (#125), withdrawal stops sharing (this PR) | No written publication policy | Draft policy page | NEEDS-APPROVAL |
| M2-NOTE-01 | Notifications without sensitive previews (§19) | PARTIAL | Match and concern emails omit names, contacts and details | No in-app inbox or preferences | Phase 3 | — |
| M2-UX-01 | Mobile, Urdu/English, RTL, WCAG 2.2 AA (§20) | PARTIAL | Larger form text, 44 px targets, Urdu affidavit RTL | No automated a11y audit | Run axe-core + Lighthouse on key pages | — |
| M2-DB-01 | RLS, grants, SECURITY DEFINER, search_path (§21) | PARTIAL | 43/45 RLS; anon/authenticated grants = 0; no SECURITY DEFINER; 37 FKs | `FinanceInternalTransfer`, `FinanceCustodian` without RLS; 2 functions with mutable search_path | Reviewed migration to enable RLS + set search_path | Production migration approval |
| M2-BK-01 | Encrypted backup, isolated restore, selective recovery (§24) | PARTIAL | #122 merged (scope + restore test); #123 one-click encrypted backup + `direct-restore.mjs` | RPO/RTO undefined; selective recovery not built; owner key not yet set | Define RPO/RTO; activate with owner key | Owner action |
| M2-QA-01 | Unit, integration, e2e, security, a11y, restore tests (§25) | PARTIAL | 20+ suites incl. real-router and PGlite tests | No Playwright e2e or axe | Add e2e for submit → approve → match → interest | — |
| M2-SOC-01 | Social and operational usability testing (§26) | MISSING | — | — | Small consenting-adult pilot with synthetic data | NEEDS-APPROVAL |
| M2-PROD-01 | Production readiness and authorization (§29, §30) | NOT READY | Draft PRs #123, #124, #125 and this PR; previews checked | — | Review, merge, authorize deploy | Owner authorization |

## 3. Changes in this PR (AEA-MAT-04)

1. **Scoped verification wording**: the public card shows "Identity documents checked by the Anjuman office" or "Identity and details reviewed by the Anjuman committee", plus a limitation note. Replaces "Verified by the Anjuman" (Plan §4/§9).
2. **Candidate privacy controls**: pause profile, and withdraw consent (hides the profile, turns off sharing, locks released photo/contact). Never checks payment (§23).
3. **Report a concern**: categories (harassment, impersonation, fake profile, misuse, coercion, payment, other). Confidential, with an email that carries no details, plus an admin "Concerns" tab with a note-required status history. Closed cases are not silently reopened (§5/§22).
4. **Reference checks**: staff record verified / partially verified / unable to verify / discrepancy identified, with a factual note and consent confirmation. History is kept and candidates can't overwrite it (§11).

## 4. Form registry — existing equivalents (Plan §7/§16)

| Form | Existing equivalent | Status |
|---|---|---|
| F01 Existing Member Account Linkage | `linkedMemberForUser`, member claim | Exists |
| F02 Independent Service Account Registration | Candidate form (non-member) | Partial (no category) |
| F03 Adult Eligibility Declaration | Age gate + affidavit | Exists |
| F04 Identity Verification | CNIC upload + verification state | Exists |
| F05 Authorized Representative Consent | — | Missing |
| F06 Personal Information Correction | Edit profile / office correction | Exists |
| F07 Privacy Consent | Privacy section, share permissions | Exists |
| F08 Affidavit and Declaration | AEA-HALF-1 | Exists (legal review pending) |
| F09/F10 Reference Verification 1/2 | Reference intake + checks | Exists (this PR) |
| F11/F12 Legal Review Request / Report | Legal assistance request, legal states | Partial |
| F13 Verification Certificate | — | Missing |
| F14 Fee Assessment | Service quote | Exists |
| F15/F16 Payment Submission / Verification | PaymentSubmission + Finance review | Exists |
| F17 Discount Authorization | Per-case fee revision (audited) | Partial |
| F18 Free Campaign Authorization | Free-until policy, two-officer approval | Exists |
| F19 Refund Request | — | Missing |
| F20 Administrative Approval | Approval checklist + status | Exists |
| F21 Request for Correction | — | Missing (no state) |
| F22 Appeal | — | Missing |
| F23 Complaint and Safeguarding Report | Concerns | Exists (this PR) |
| F24 Service Rating and Feedback | — | Missing |
| F25 Consent Withdrawal | Withdraw consent | Exists (this PR) |
| F26 Account Closure | Family connection close; case closure | Partial |
| F27 Data Deletion Request | — | Missing |
| F28 Administrative Incident Report | — | Missing |
| F29 Backup and Recovery Authorization | Backup runbook + restore report | Partial |
| F30 Financial Reconciliation | Finance reconciliation tools | Exists |

## 5. Decisions needed from the organization

1. Separate **Independent Service Account** category and its nationwide scope (M2-ACC-01).
2. New roles: **General Secretary**, **Legal Officer**, **Safeguarding Officer**, **Read-only Auditor** (M2-DASH-01).
3. Affidavit v2 clauses and a **legal review** of affidavit and certificate wording (M2-AFF-01, M2-CERT-01).
4. **Retention periods** and the deletion procedure (M2-PRIV-03).
5. Refund and discount rules (M2-FIN-03) and the ledger head for service income (M2-FIN-04).
6. Authorization for the reviewed **database migration**: RLS on 2 finance tables and function search_path (M2-DB-01).
7. **Admin MFA** and firewall rules (M2-AUTH-02/03).

Remaining risk is documented above. The system is **not production-ready** under Plan §30 until the items marked NEEDS-APPROVAL/NEEDS-LEGAL are decided and an explicit deployment authorization is given.
