# AEA-068 — Historical Membership: Master Policy, Discussion Backup and Implementation Contract

**Organization:** Anjuman-e-Araian Faisalabad  
**System:** anjumanearaian.org  
**Master tracking issue:** [GitHub Issue #68](https://github.com/anjumanearaian/anjuman-araian-faisalabad/issues/68)  
**Document version:** 1.0 | 21 December 2026 (Pakistan time)  
**Status:** OWNER REQUIREMENT DOCUMENTED — PROPOSED FOR REVIEW; NOT IMPLEMENTED OR RELEASED BY THIS DOCUMENT.  
**Governance:** GOV-01, GOV-02, GOV-03, GOV-04, GOV-05, GOV-06, GOV-09, GOV-10, GOV-11, GOV-12, GOV-13, GOV-14, GOV-15; proposed clarification GOV-16 below.

## 1. خلاصہ اور حتمی انتظامی فیصلہ

انجمن آرائیاں فیصل آباد کے وہ تمام اراکین جو موجودہ آن لائن نظام کے اجرا سے پہلے تنظیم کے باقاعدہ رکن تھے، ان کی تاریخی رکنیت (Historical Membership) کو مستقل طور پر تسلیم کرنے، محفوظ کرنے اور منظم کرنے کے لیے الگ انتظامی سہولت برقرار رکھی جائے گی۔ یہ سہولت پہلے سے اپ لوڈ شدہ اصل فہرست تک محدود نہیں ہوگی۔ جو حقیقی پرانا رکن اس فہرست یا ڈیٹابیس میں شامل نہیں ہوا، اسے بھی مجاز Super Admin متعلقہ اصل رجسٹر یا مستند تنظیمی شواہد کی بنیاد پر شامل کرسکے گا۔

Historical Member کے فارم، فہرست، پروفائل، منظوری، کارڈ اور QR Verification میں کسی ادائیگی کا اندراج، مطالبہ، حیثیت، فیس کا خانہ یا Finance Approval کی شرط نہیں ہوگی۔ یہ رکنیت کی انتظامی شناخت اور تصدیق کا مستقل راستہ ہے۔ کسی سابقہ مالی ریکارڈ کو تبدیل یا حذف کرنے کی ضرورت نہیں ہوگی۔ مالیاتی نظام اپنی جگہ برقرار رہے گا اور حقیقی نئی مالی سرگرمیوں پر پہلے سے منظور شدہ قواعد لاگو ہوں گے۔

Historical Member کو اس کی اصل Membership Category کے مطابق عام رکن، Life Member، Patron یا Overseas Member کی وہی منظور شدہ سہولتیں، رکنیت کے حقوق اور تنظیمی سرگرمیاں حاصل ہوں گی جو اسی درجے کے فعال اور منظور شدہ دوسرے اراکین کو حاصل ہیں۔ ہر پرانے رکن کو خودکار طور پر Patron قرار نہیں دیا جائے گا؛ جو اصل میں Patron ہے اس کا درجہ، اختیار اور شناخت برقرار رہیں گے۔ تنظیمی عہدہ اور سسٹم کے انتظامی اختیارات علیحدہ، باقاعدہ منظورشدہ تقرریوں سے حاصل ہوں گے۔

Super Admin تنظیم کے اندر مجاز افراد کو علاقے، شاخ اور ذمہ داری کے اعتبار سے اختیارات دے سکے گا۔ عام پروفائل کی اصلاح کسی دوسری غیر متعلقہ منظوری سے مشروط نہیں ہوگی۔ رکنیت کی حقیقی تصدیق، نجی معلومات کی حفاظت، اصل شناخت، تبدیلیوں کا Audit Log اور عوامی اشاعت کی اجازت برقرار رہے گی۔

**ایک رکن، ایک مستقل شناخت، ایک رکنیت نمبر، ایک مرکزی ریکارڈ۔** دفتر، ویب، ممبر پورٹل، کارڈ اور دیگر خدمات اسی ریکارڈ کو استعمال کریں گی۔ Historical Membership مستقل فعال سہولت ہوگی؛ Issue #68 حقیقی عملی تصدیق سے پہلے بند نہیں ہوگا۔

## 2. Complete discussion and decision record

This section preserves the substance of the owner discussion, not private member records or a verbatim conversational transcript.

| Prior issue / owner concern | Governing decision for the next release |
|---|---|
| Original pre-system registry/CSV was imported; some existing profiles cannot be completed or corrected because dependent workflow states block general editing. | Review the whole verified historical cohort, not only the two reported examples. Routine office profile edits must save independently of unrelated workflow states. |
| Some older members were accidentally moved into an ordinary online-application state; their original records and identities must be restored. | Find and use the existing canonical record. Recognize historical membership through administrative evidence and approval. Never create a replacement record, overwrite the original number or erase audit history. |
| Other genuine pre-system members were never entered. | Keep a permanent **Add Historical Member** action, with duplicate checking, evidence of prior membership and a recorded office decision. Not a one-time import. |
| Super Admin and delegated administrators need flexibility. | Distinct, server-enforced membership authority and scoped editing; Super Admin can authorize, amend and revoke grants. Office staff must have actionable routes, not dead ends. |
| Historical membership should not be dependent on the Finance department. | The historical admission, membership approval, profile maintenance and eligibility path must not include a Finance approval checkpoint or a financial data field. Historical recognition is not a financial transaction or financial adjustment. |
| Patron and other historical members need the same services and membership facilities. | Retain the original category, applicable effective/expiry terms, eligibility and verified governance assignments. Approved historical members access the same eligible service catalogue as comparable approved members. |
| Membership cards, QR, profile, A4/PDF and sharing should display the same identity. | Reuse the canonical profile, category, membership approval, consent and card eligibility function. Existing URLs, permanent IDs and document references stay stable wherever compatible. |
| A single administrative correction should propagate consistently across modules. | One backend service and canonical ID, controlled field updates and dependent read-model invalidation. Module-specific rules and privacy remain independent. |
| Do not perform another full database rollback or repeatedly reimport the old list. | Use additive, reviewed changes and an individually assessed reconciliation queue; preserve newer records and all existing documents and history. Back up and test restore before release. |
| Repeated source changes and issue comments did not prove the live result. | Report source, CI, staging and production separately. Demonstrate authenticated add, edit, review, approval, card/QR and service access on the actual deployed system before completion. |

## 3. Scope and boundaries

### 3.1 Historical membership definition

A historical member is an individual whose Anjuman membership predates the online membership system and is supported by the organization's authoritative original membership register, an authorized import record, a membership card, minutes/decision record or a documented office attestation from an authorized officer. The exact historical-system cutoff date must be established from organizational records and configured/approved by the owner; do not guess a calendar date or infer historical status only from a current workflow value.

The historical membership workflow contains **identity, membership origin, category, membership record/evidence, administrative decision, profile, consent and activity access only**. No monetary amount, fee, receipt, financial approval, new checkout, payment-status selector or financial proof field is part of this workflow or the historical membership-facing profile. Do not manufacture or infer any financial fact from a historical membership decision.

### 3.2 In scope

- Locate and edit existing members from the original approved historical register/CSV, including incomplete legacy records.
- Add an actual pre-system member not yet represented by a canonical record, with an original membership number where verified and available.
- Review evidence and correct administrative membership status when genuine historical membership is established.
- Maintain valid membership category, original identity, profile details, family details, approved documents, photo, contact, office/branch and region; follow existing retention and consent rules.
- Super Admin approval and explicit delegated membership administration, including regional/branch scope.
- Existing directory and member portal, membership card/QR, members' eligible activities, committees, notices, profile documents and all membership-linked services under their own established rules.
- Incomplete historical records: save lawful edits; communicate missing profile/card requirements separately; support later completion.

### 3.3 Out of scope and non-negotiable preservation

- New ordinary membership applications and current service-specific accounting rules remain unchanged.
- Historical recognition does not change any existing financial field, evidence, submission, balance, transaction, history or report. Keep the pre-existing accounting system and its controls intact. It is not an authorization to waive a genuinely new obligation or to falsely represent historical facts.
- Do not auto-grant Patron status, voting rights beyond the constitution/category, committee office, expired membership renewal, privileged account roles, consent, publication or unrestricted access to sensitive data.
- Do not hard-delete, mass-approve, bulk-reclassify using guessed provenance, duplicate a member or change permanent numbers to evade a review. Do not perform a full production rollback.
- No new parallel membership database, no second canonical identity and no copied private records in GitHub.

## 4. Current system and verified state at the time of drafting

The application is built around React/Vite administrative screens, a same-origin API on Vercel, an Express/Prisma backend and Supabase PostgreSQL. The main routes, central Member record and existing authentication remain the foundation.

| Layer | Observed current implementation | Required change |
|---|---|---|
| Office UI | `src/app/pages/AdminMemberCenterPage.tsx` offers Add Member, member editing, Historical Payments and Historical Reactivation. The profile-only action was deployed in PR #116. | Create a clearly labelled **Historical Members** view and explicit **Add Historical Member** action; reuse the common profile component with only historical-administration fields. |
| Generic creation | `src/app/lib/memberStore.ts` calls /members/admin-create; the Vercel catch-all `api/[...path].ts` has a creation handler. | A separate, explicitly authorized historical administration contract, with original membership provenance and auditable review; avoid using generic create as a shortcut for an already-existing member. |
| Existing record editing | `backend/routes/members.ts` has role-checked member edit and existing historical recovery endpoints. | Implement independent profile edits and historical recognition; retain original identity and separate ordinary workflow states. |
| Database | The live financial guard affects changes to the existing Member financial-status field; PR #110's historical recovery function marker was absent in prior read-only inspection. | Do not use that field as historical membership authority. Design the new membership-basis/recognition contract separately and preserve the existing guard and history. |
| Roles | Existing role keys are defined by the server in `backend/middleware/auth.ts`; geographic delegation and named membership-role grants were not demonstrated as implemented. | Reuse verified role storage where possible; add reviewed module/action/scope grants and test privileges server-side. |
| Cards and services | Existing membership approval and eligibility are reused across screens; some older records showed blocked card eligibility. | Centralize effective membership eligibility, including the approved historical basis; keep identity completeness, current validity, privacy and category rules. |

Previously verified read-only snapshot: **327 total member records, 325 not archived and 425 stored-file records** on 21 December 2026. These are historical audit observations, not a permanent count or proof that 325 members are historical. The exact original import cohort must be reconciled against the protected source register. Earlier volume figures and deployment evidence are not a substitute for current authenticated acceptance.

A current encrypted database backup was located and its checksum and full archive-read test passed. Independently re-reading the restored database was blocked by local authentication; a guarded production migration attempt was rejected on that gate. Earlier local rehearsal was reported successful but did not satisfy the independent release check. The existing PR #110 is not a complete implementation of this newly clarified independent membership-recognition policy and must not be bypassed or repurposed to alter existing accounting states. Document and reconcile its future scope with GOV-16 below. No production changes are made by this specification.

Relevant records: [PR #110](https://github.com/anjumanearaian/anjuman-araian-faisalabad/pull/110), [PR #116](https://github.com/anjumanearaian/anjuman-araian-faisalabad/pull/116), [production source-release evidence](https://github.com/anjumanearaian/anjuman-araian-faisalabad/issues/68#issuecomment-7916584203), [backup/recovery gate evidence](https://github.com/anjumanearaian/anjuman-araian-faisalabad/issues/68#issuecomment-7916824983), [ongoing historical-entry clarification](https://github.com/anjumanearaian/anjuman-araian-faisalabad/issues/68#issuecomment-7916967316). Existing repository references: AGENTS.md, MASTER_TECHNICAL_GOVERNANCE.md, AEA_068_OFFICE_AUTHORITY_RECOVERY.md, AEA_068_HISTORICAL_RELEASE_GATE.md in docs/ where applicable.

## 5. Proposed domain and storage model (design, not deployed schema)

Reuse existing `Member.id` and permanent `Member.memberNo` (and original form number). Keep `AuthUser` separate from a membership record; contact correction does not establish ownership of a login account. Existing `MemberAuditLog`, files, relationships, categories, public visibility and service references remain authoritative.

Inventory the actual schema first, then prefer existing equivalent fields. Proposed minimal additions or equivalents:

| Property | Meaning and rule |
|---|---|
| Membership basis | Stable enum such as STANDARD / HISTORICAL_REGISTER. Classification is verified by an authorized officer; not derived from any financial value. |
| Historical provenance | Protected source type and reference, historical register identifier or evidence document reference, original membership number if separately stored, original membership/admission date or year if verified. Unknown stays unknown; never manufacture a date. |
| Evidence review | Review outcome, verified actor ID from current server authorization, reason, timestamp, version; restrict original evidence and attestation metadata to authorized staff. |
| Membership category | Existing category key, e.g., ordinary, life, patron or overseas. Historical status is not a new category or an automatic upgrade. |
| Membership status | Use the canonical membership status and a reviewed transition matrix. A historical basis is accepted only with an explicit administrative eligibility decision; historical origin does not override suspended, deceased, archived or expired states. |
| Approval dates | Preserve the original verified membership date separately from the system recording/review date; avoid replacing a known original approval date. |
| Publication and identity | Existing consent, visibility, required fields, card eligibility, account linking and identity review, with no new assumptions. |
| Audit | Immutable before/after values, actor, scope, reason, operation ID, outcome and accurate timestamp; maintain historical recognition history. |

Use a normalized one-to-one or equivalent historical provenance record referenced by canonical `Member.id` only if the existing schema cannot hold this information appropriately. Do not duplicate Member data. Use restrictive foreign keys, uniqueness where the organization can verify source-key uniqueness, concurrency/version checks, RLS or equivalent server access controls and transactional approval/audit. Any new database design requires versioned additive migration, backup and restore verification, staging tests and a reviewed rollback. No SQL is to be executed from this document.

### 5.1 Eligibility — shared service, not client-side trust

Proposed logical model:

```text
historical basis verified + administrative membership approval
  + valid membership category and current membership status
  + applicable constitutional, privacy and service requirements
  = effective eligible historical membership
```

- A regular historical member uses approved historical membership eligibility; a historical Patron uses the same verified Patron category rules as another approved Patron. Do not require another financial clearance to establish historical membership.
- If the record is historical but not yet verified/approved, keep it in a membership-evidence review queue. A member may have profile data corrected before membership recognition is complete.
- Existing financial/ordinary membership rules are used by the corresponding ordinary workflows, not as the gate for the new historical administration path.
- For public display and QR, apply the same canonical eligibility logic and existing privacy/consent/identity checks. Publication remains independent of administrative eligibility; avoid leaking private documents.
- Existing current activity rules (individual application conditions, accessibility, event participation, committee appointments and service-specific policies) remain intact.

## 6. Target user workflow

### A. Historical Members dashboard

Navigation: **Admin > Members > Historical Members**.

- **Add Historical Member**, **Open / Edit Profile**, **Review Historical Membership**, **Approve / Return for Correction**, **Archive / Restore**, **View Card**, **Share / Download**, **Audit History** — display only permitted and relevant actions.
- Search member name, existing member number, register reference (restricted to authorized staff), category, region/branch and administrative review state.
- Show total validated historical members, awaiting evidence review, incomplete profiles, active/published versus not eligible, and unresolved duplicate/collision cases. Keep counts scoped, not hardcoded.
- Do not show financial fields or Finance approval messages within the historical member form, listing or membership review. Separate ordinary accounting administration, with its own navigation and access.
- Use clear Save Profile and Review/Approve actions; never discard edits or silently modify unrelated status. On blocked approval, present the precise administrative reason and authorized next step.

### B. Add a genuine historical member who is absent from the system

1. Search current and archived membership register by permanent number, normalized CNIC or other authorized identity key; show a safe potential-match response.
2. If a match exists, open that original record. If a collision exists, route to individual identity review. Never overwrite, renumber or create a duplicate to work around a block.
3. If absent, enter authorized profile data and original historical membership record reference; choose the true original category. If an old number is evidenced, retain it subject to uniqueness; else use the approved canonical numbering rule without guessing a legacy number.
4. Record pre-system membership evidence and its administrative verification. Do not ask for any financial input.
5. Save draft/pending evidence review if incomplete; Super Admin or properly delegated approver makes the membership decision. When allowed, complete entry and membership approval in one atomic transaction and record the audit.
6. Re-read the canonical record after successful save. Assess card/visibility with shared eligibility rules and show any remaining profile or consent requirements.

### C. Existing imported historical member

1. Match original register row to the existing Member ID and permanent number. Use archived/duplicate review where appropriate.
2. Open existing profile. Save lawful changes to permitted fields even if unrelated fields are missing. Preserve all unrelated states, original ID, number, role assignments and documents.
3. Review and confirm historical origin and eligibility using administrative records, then restore/approve membership when the evidence and governing membership rules support the decision. No automatic restoration of genuinely inactive, expired, deceased or suspended membership.
4. Update only affected fields and preserve original historical dates. Record before/after, evidence reference and authorized actor.
5. Refresh the admin listing, member profile, public card, QR endpoint and eligible services. Existing URLs and QR identity remain stable.

### D. Activity and service continuity

Historical members must be treated like comparable approved active members of the same actual category by the membership-dependent features already available: member portal/directory, approved profile and membership card, QR verification, category privileges (including Patron privileges where actually held), A4/PDF documents, eligible notices, committee participation under valid appointments, eligible events and applications, business directory, welfare/education and other enabled member services. Apply the existing module-specific eligibility, permission and privacy policies; do not invent features that have not been implemented. An ordinary profile correction affects the relevant canonical view, not a wholesale reset of membership or activity records.

## 7. Administration and access matrix — proposed target

| Action | Super Admin | Authorized membership / regional admin | Scoped profile editor | Finance staff | Ordinary member |
|---|---|---|---|---|---|
| View historical membership administration | All authorized records | Granted records/region | Granted fields | No administrative access solely from a finance role | Own permitted profile only |
| Add historical record and prepare evidence | Yes | Only if expressly granted | No | No | No |
| Edit routine profile fields | Yes | Granted records and fields | Granted fields only | No from finance role | Existing allowed self-service fields |
| Review and approve historical membership | Yes | Only explicit approval grant and scope | No | No from finance role | No |
| Change category or correct sensitive identity | Verified underlying evidence and audit | Explicit permission and review only | No | No from finance role | Request correction |
| Publish or withdraw when eligible | Yes, subject to consent and rules | Explicit grant, scope and eligibility | No by default | No from finance role | Existing allowed privacy controls |
| Archive/restore; grant/revoke authority | Authorized, audited and reversible | Only explicit archive/restore delegation; cannot assign authority by default | No | No from finance role | No |
| Protected audit and original evidence | Restricted current authority | Minimum necessary within scope | No unless granted | No solely from finance role | No |

Super Admin retains institutional authority to grant and revoke access. Enforce live role, action, region/province, district/city, branch and organization assignment as applicable. Scope and role titles are not synonymous. Keep the last valid Super Admin protected. Reject stale/revoked sessions and out-of-scope URL tampering, queries, search, exports and file reads or uploads. Never rely on client-side hiding alone. Do not automatically assign new named roles or broaden general admin rights; the actual grant mapping requires owner-approved assignments and testing. Existing approved non-membership capabilities stay unchanged.

## 8. API architecture and integration contract

```mermaid
flowchart TD
    UI[Admin Historical Members] --> API[Membership API]
    API --> AUTH[Live role and scope checks]
    AUTH --> ID[Canonical identity and historical evidence review]
    ID --> MS[Membership service]
    MS --> DB[(Canonical Member and protected provenance)]
    MS --> AUD[(Member audit log)]
    DB --> EL[Shared membership eligibility and privacy rules]
    EL --> ADM[Admin and member portal]
    EL --> CARD[Membership card and QR verification]
    EL --> ACT[Eligible services and activities]
    FIN[Independent accounting workflows] --> EXIST[(Existing accounting data preserved)]
```

Financial authorization is not in the historical membership control flow. The diagram does not imply deletion or a new silo: canonical member links used by other existing modules stay intact; only the membership decision path is separated.

Proposed versioned endpoints, to reconcile with existing routing conventions:

- `GET /api/members/historical` — role- and scope-filtered paginated registry.
- `POST /api/members/historical` — genuinely absent member intake, evidence validation, canonical duplicate checks and audit; no creation of a replacement.
- `POST /api/members/:id/historical-review` — verified origin/eligibility decision with optimistic version; optionally approve in the same transaction.
- `PATCH /api/members/:id` or existing profile-only contract — only permitted changed fields; preserve organization and unrelated state.
- Existing protected asset, category, archive, directory, member account, card and QR API routes use the applicable canonical eligibility and authorization contract. No duplicate card identity.

Exact route names are proposed, not live. Retain API compatibility, typed requests/responses, field allowlists, no unrelated nested inputs, idempotent action tokens, semantic HTTP and reason codes (e.g., DUPLICATE_MEMBER, HISTORICAL_EVIDENCE_REQUIRED, OUT_OF_SCOPE, STALE_RECORD, IDENTITY_REVIEW_REQUIRED, CONSENT_REQUIRED). Use transaction locks or optimistic version checks, bounded queries and audit in the same transaction. Invalidate dependent read models and re-read after saving. Private data stays private; use public-safe projection for directory/QR; never publish CNIC, evidence or contact/role data beyond consent and policy.

## 9. Recovery and reconciliation method — no reimport or full rollback

1. Make a fresh protected read-only reconciliation inventory of the original approved CSV/register and present canonical membership IDs. Report matched, missing, duplicate/ambiguous, archived and inconsistent administrative records in a restricted office queue. Do not store the source CSV or private evidence in GitHub.
2. Verify current encrypted backup, integrity and actual isolated restore; record independent QA evidence and exact counts/fingerprint. Preserve the current production schema, files, new registrations, relationships and audit.
3. Confirm the new policy and data fields with the owner, including the historical cutoff date and delegated roles. Inventory all read/write guards, category/approval code, card/QR and service dependencies.
4. Use reviewed additive schema changes, tested canonical identity checks, a state transition matrix and a reversible rollout flag. No destructive changes or mass resets. Preserve the older independent accounting workflow; never change existing financial values to make a member eligible through the new policy.
5. Implement UI and common membership service on a feature branch. Use explicit per-record evidence and administrative review, not a blind bulk classification. Apply only an approved reconciliation mapping, with audit and verification.
6. Test the complete path with synthetic members in an isolated restored environment. Check unchanged non-membership services and existing accounting records.
7. Verify exact migration revision and deployment source, passing CI, reviewed diff, independent test evidence, backup/restore and rollback readiness. Obtain release-specific approval before production migration/deploy; a blocked prior action cannot be bypassed by this policy.
8. Perform canonical member/directory/card/QR/activity verification and authorized authenticated acceptance tests on production without manufacturing financial facts or duplicating real records. Report actual commit, build/deployment and resulting evidence. Keep Issue #68 open until owner acceptance.

Rollback: revert the new application release or disable the reviewed historical-entry rollout feature; if an additive schema migration needs correction, use a reviewed targeted forward or rollback migration preserving all newly accepted records and audit. No full database restore unless a separately authorized disaster-recovery incident requires it.

## 10. Release-blocking acceptance checklist

| ID | Acceptance criterion | Required evidence |
|---|---|---|
| HM-01 | Original imported historical cohort reconciled against canonical IDs; genuinely missing records can be added permanently. | Restricted count/match report, synthetic duplicate and archived-match tests, authorized sample. |
| HM-02 | Historical admission, review and approval have no financial inputs or Finance approval dependency; unrelated accounting records are unchanged. | UI/API field and role assertions, database invariants, synthetic successful approval with otherwise unchanged underlying states. |
| HM-03 | Existing record profile edits save independently of review state or other unrelated incomplete fields; membership status and untouched fields persist. | Before/after and re-read for pending, approved, rejected, archived (where permitted), incomplete legacy and other valid states. |
| HM-04 | Canonical ID, original membership number, category, verified dates, documents and roles are preserved; genuine duplicate/conflict fails safely. | Unique identity/checks, immutable audit, transaction and concurrent/inconsistent submission tests. |
| HM-05 | Membership approval is an explicit authorized administrative decision; unverified claims are returned for review. | Role and evidence positive/negative tests; revoked session, out-of-scope request, repeated action, no auto-restoration of invalid status. |
| HM-06 | Active approved historical Patron and other categories have the same applicable category privileges and service eligibility as equivalent standard members. | Paired synthetic member comparison, member portal, activity/service outcomes; no automatic category upgrade. |
| HM-07 | Same canonical profile, eligibility, card, A4/PDF and QR verification on admin, portal and public surfaces when authorized. | Desktop/mobile screenshots, API and QR re-read, privacy/consent and incomplete profile denial tests. |
| HM-08 | Super Admin can grant/revoke explicit regional and module scope, with no cross-region data access and preserved existing role behavior. | Role matrix, scope read/write/search/export/upload tests; grant/revocation and last-Super-Admin protections. |
| HM-09 | All pre-existing new member/account/application and accounting workflows remain intact; no global trigger disable, unauthorized data write or data loss. | Regression suite, database baseline comparison, unchanged original accounting rows/links, files and audit history. |
| HM-10 | Backup restore, forward migration and targeted rollback verified independently. | Protected archive/restore evidence, tested migration, rollback notes, exact revision. |
| HM-11 | Actual live implementation accepted by owner: add genuine historical member, edit existing historical profile, approve with membership evidence, show eligible card/QR and service access without financial dependency. | Authenticated production acceptance report, commit/deployment URL, evidence timestamps and owner sign-off. |

Status values: VERIFIED PASS, VERIFIED FAIL, UNVERIFIED, BLOCKED, NOT APPLICABLE. No criterion may be signed off merely because a button exists or a directive was uploaded. Record known defects and release gates explicitly.

## 11. Proposed governance clarification: GOV-16 — Historical membership recognition

This proposed text is intended to reconcile the owner's latest instruction with GOV-14/15 in a reviewed governance change. It does not itself grant new production permissions or authorize deployment.

1. Recognize bona fide pre-system membership as a distinct administrative basis from ordinary online intake and accounting. Historical admission, review, category recognition, approval and profile management require genuine organizational membership evidence, the authorized membership decision and the applicable identity and privacy safeguards. They do not require financial fields or Finance approval.
2. Preserve the canonical Member identity, category, known historical dates, original documents, governance appointments and all existing accounting history. Historical recognition does not classify or amend a financial fact; GOV-04 and the existing accounting correction workflow remain in force for actual accounting actions.
3. An approved and currently valid historical member participates in all eligible services and activities of the same verified membership category, including Patron where evidenced, subject to constitutional, identity, consent, validity, organizational and module-specific rules.
4. Keep a permanent explicit add/recognize/edit/review path for existing and genuinely absent historical members. Super Admin controls audited, scoped delegation; ordinary profile changes are independent of unrelated workflow status. Do not use duplicate creation, a global guard bypass, automated mass approval or a full restore as a workaround.
5. For historical **membership recognition and membership eligibility only**, this policy supersedes older requirements that tied historical administrative approval to an accounting classification. Earlier separate financial correction requirements remain applicable only when someone specifically requests an authorized correction of an existing financial record. Review and reconcile existing migration #110 without deploying an alternate path to modify financial data.
6. Implement through reviewed code/schema changes, independent QA, verified recoverable backup, targeted rollback plan and authorized production acceptance under GOV-11. Keep Issue #68 open until verified.

## 12. Delivery and status

This document is a **discussion backup, owner requirement and technical specification**. It is not a database backup, a code-completion claim, a release instruction to bypass controls or evidence that permanent Historical Members functionality is operational.

**Next implementation order:** historical membership domain/eligibility and role contract → additive schema & provenance review → independent Add Historical Member / existing record workflows → canonical profile/card/QR/services integration → synthetic and restore-tested QA → authorized production release → owner acceptance.

No member names, CNICs, private register, credentials, source CSV, identity documents, user data or database dump are included in this specification. GitHub should retain this document under the existing Master Issue #68 review process.
