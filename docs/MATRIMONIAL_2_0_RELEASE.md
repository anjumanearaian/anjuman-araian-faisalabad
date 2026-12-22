# Matrimonial Services 2.0 — Release Guide (one PR)

Anjuman-e-Araian Faisalabad · 22 Dec 2026 · Branch `release/matrimonial-2-0` · GOV-01/03/04/05/09/11/12/13

This single release replaces draft PRs #123, #124, #125 and #126. Requirements, evidence and open decisions are in [`MATRIMONIAL_2_0_REQUIREMENTS_REGISTER.md`](MATRIMONIAL_2_0_REQUIREMENTS_REGISTER.md).

## 1. What is in the release

| Module | What users get |
|---|---|
| Fees (AEA-MAT-02) | Any fee incl. **0 (free)**, **free until a date**, member / non-member rates, raise or lower later; two-officer approval in Finance. Per-case fee up/down by the Super Admin, never below money received. |
| Compulsory fee switch | When ON, a case with fee > 0 can't be approved or shown until Finance verifies the payment. |
| Matching | Every compatible candidate at **≥ 50%** is shown (no 30 limit). |
| Form (AEA-MAT-03) | Affidavit **حلفیہ بیان** (Allah Hazir-o-Nazir, Khatm-e-Nabuwwat, truth of all information) in a sign-before-submit dialog; CNIC front/back; family biodata; larger mobile-friendly text. |
| Deeper compatibility (AEA-MAT-05) | Optional, private research-based questions: values & life expectations with deal-breakers, conflict & emotional style, 20-item personality. Others see percentages only. |
| Sharing | Public basic card `/rishta/<code>` (consent-based, no name/photo/phone) and an admin "Available & share" tab with WhatsApp / Facebook / copy. |
| Safeguards (AEA-MAT-04) | Candidate **pause / withdraw consent** (never payment-gated), **Report a concern** + admin Concerns tab, **reference check outcomes**, scoped verification wording. |
| Backup (AEA-BK-02/03) | Migration history in backups; isolated restore test; one-click **encrypted complete backup** in the Admin Panel (off until the owner's public key is set). |

## 2. How the deeper compatibility works (research basis)

The match score stays two-way: A's preferences checked against B, and B's against A, then averaged. Three optional modules are added. A module counts only when **both** people answered it, so skipping questions never lowers anyone's score.

| Module (weight) | Measures | Why (summary of research) |
|---|---|---|
| Values & life expectations (very important) | Living arrangement, wife's career, children, where to settle, household roles, spouse's studies; optional **deal-breaker** flag per item | Similarity in values, religiosity, roles and life plans (homogamy) is one of the most consistent predictors of marital satisfaction. Deal-breakers prevent late-stage breakdowns, so a gap of 2+ points on a marked deal-breaker caps the match below 40%. |
| Conflict & emotional style (important) | How one handles disagreement, expresses feelings, copes with stress, reconciles, balances closeness and space, readiness | Mismatched conflict styles (e.g. pursue–withdraw) predict recurring friction (Gottman; Christensen & Heavey). Measured as **preferences**, not as health. |
| Personality similarity (nice to have) | Mini-IPIP, 20 statements: sociability, warmth, organisation, curiosity (+ emotional steadiness shown only to the candidate) | Public-domain IPIP items (Donnellan et al., 2006). Similarity effects are modest, so this has the lowest weight. Emotional steadiness is **never used to rank** anyone, to avoid stigma. |

**What is deliberately not collected:** mental-health screening or diagnoses. They are sensitive health data, they create stigma and discrimination risks, and the master plan (§8) says to avoid collecting them. Health matters stay private for families to discuss after mutual interest. The candidate sees their own trait summary; other families see only category percentages. Scores support human judgement and do not predict any marriage.

## 3. Practices adopted from leading rishta platforms

- Verified profiles before matching (Dil Ka Rishta).
- Interest → accept → contact release, and photo privacy tiers (Shaadi.com and others).
- No phone numbers or photos in public listings.
- Explainable two-way scores ("Why this score?") with deal-breakers.
- Report / safeguarding route and candidate control over visibility.

The Anjuman's office verification and affidavit go further than most apps on trust.

## 4. Standards alignment (guidance only — no certification claimed)

| Standard | Where applied |
|---|---|
| OWASP Top 10 / ASVS | Server-side role checks on every request (A01); input validation with zod; no secrets in client; rate limits; signed backup plans; card text sanitised against contact leakage |
| OWASP API Security | Object-level authorization (owner checks on profiles, files, visibility); no SQL from clients; minimal responses |
| ISO/IEC 27001 / 27701, Privacy by Design | Data minimisation (anonymised matching, card filter); purpose limitation; append-only audit log; encryption of backups; consent withdrawal |
| NIST CSF / ISO 22301 | Encrypted backups + isolated restore rehearsal; documented recovery |
| WCAG 2.2 AA | 44 px targets, larger type, labels, radio-group semantics, Urdu RTL text; **full audit still to run** |
| Safety by Design | Adult-only gates, concern reporting, withdrawal locks released photo/contact |

Open security items (register §5): admin MFA, Vercel firewall rules, 7 readable Vercel secrets, RLS on 2 finance tables, function search_path.

## 5. A-to-Z update procedure

No database migration is needed. Everything uses existing tables and JSON fields, verified on 22 Dec 2026.

1. **Back up first.** Run the local recovery backup (`E:\Anjuman-Recovery\Start-Here.cmd`) or confirm the latest Supabase backup.
2. **Review the PR** on GitHub (Files changed + CI). Approve.
3. **Merge** the PR into `main` (one merge).
4. **Deploy to production.** Git auto-deploy is off for this project, so use Vercel → Deployments → *Redeploy / Promote* of the `main` build, or ask Claude to create the production deployment once you approve.
5. **Configure (owner, in the Admin Panel / Vercel):**
   - Finance → *New case fee schedule*: e.g. member 0, non-member 0, or a free-until date. Propose, and a second officer approves.
   - Leave **Fee is compulsory** OFF while the service is free.
   - Optional backup: Vercel Production env `AEA_BACKUP_AGE_RECIPIENT=age1…` (public key) and `AEA_DIRECT_BACKUP_ENABLED=true`, then redeploy.
6. **Smoke checks (10 minutes):**
   - `/api/health` is ok.
   - A candidate can open the form, sign the affidavit and see "FREE".
   - Admin → Matrimonial → *Available & share* and *Concerns* open.
   - `/rishta/AAF-MAT-00000000` shows "Profile not available".
   - Super Admin → Complete Backup panel shows its status.
7. **Switch on profiles:** approve verified profiles and enable *Show on portal*; ask candidates to allow group sharing if they want WhatsApp/Facebook listing.
8. **Rollback (if needed):** Vercel → Deployments → *Instant Rollback* to the previous production deployment. With no schema change, data written by the new features stays harmlessly in JSON fields.

## 6. Test evidence

- Matrimonial: science (23), affidavit/card/fee/safeguard rules, safeguards router (33), admin router (68), fee free-period unit and PGlite service tests, release guards, consent gate, references, case minutes, legal, family.
- Membership regression: historical policy, legacy payment, receipt reconciliation, category sync (PGlite).
- Backup: recovery suite including the encrypted end-to-end restore (21 pass, 1 pre-existing skip).
- TypeScript: no new errors. Remaining errors come from the Prisma client not being generated in the build sandbox.

Status: **ready for review; not authorised for production** until the owner approves (Plan §29–30).
