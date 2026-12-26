# Matrimonial: who needs approval (owner decision, 25 December 2026)

GOV-02/03/09. This replaces "every small profile opens at once" below.

- **A member of the Anjuman** (approved, not archived): the file needs no approval. It is approved and open when it is sent, also after an edit. The server writes `profileData.noApproval`; a browser cannot. The card says "Sent by an Anjuman member", never "Verified": nobody has matched the CNIC.
- **Everyone else**: the file is hidden until the office approves it (CNIC, photo, two references). Neither the family nor the office can show it earlier. An edit goes back for approval.
- A member's file typed by the office with the member number follows the same rule once the candidate's agreement is recorded.
- Name, photo and number still open only after both families say yes.
- The office can hide or reject any file; a rejected file does not come back by itself. Under 18, no agreement, a fee that must be paid first and more than five files still keep a file closed.
- The Super Admin changes the rule in Admin, Matrimonial, Overview, "Who needs approval?" (`approval_rule_v1` in the audit list). It counts for files sent afterwards.
- The fee is separate: members are free now in the fee schedule. No fee changed.

---

# Matrimonial: small profile opens at once (owner decision, 24 December 2026)

GOV-02/03/04/09. This replaces "nothing is shown before approval" for the small profile only.

| Step | What opens | Rule in code |
| --- | --- | --- |
| Form is sent, adult candidate agrees | Small profile for matching: no name, photo, number, address or CNIC. Marked "not verified yet" | `openForMatching` |
| Family also says yes to sharing (notice `2026-12-24-v4`) | The same small profile on the website list and share link | `publicShareAllowed` |
| Office matches the CNIC and photo, then approves | "Verified" mark | `adultMatchReviewAllowed` |
| Both sides are verified and both accept | Name, photo and number, only as each side allows and as the fee record says | `adultPairReviewAllowed`, `fieldReleaseAllowed` |

- Older sharing answers (v2, v3) spoke of sharing after approval, so those files still wait for approval on the public list.
- Stays closed: under 18, no recorded agreement, rejected, paused by the family, held by the office (`privacyData.officeHold`), payment required first by the fee record, or more than five open files from one account.
- Photo and CNIC are optional when the form is sent and required before approval. A CNIC in the office file counts.
- A file typed by the office needs `officeConsent` (who told the officer, officer, time). The server writes it; the browser cannot. `POST /:id/candidate-consent` records it later.
- A photo or CNIC added by the office to a pending file does not reset the candidate's consent.
- Lists and work, currency and height rules are shared by both forms: `MatrimonialFields.tsx`, `matrimonialWork.ts`, `matrimonialOptions.ts`. Answers of the earlier forms are kept.
- No table changed. No fee changed.

## Added on the evening of 24 December 2026

- **References.** Two are required before approval. The office does not check them. When both sides have accepted and no fee holds the contacts, the other family gets the name, number, work and city, only if the form told the family so (`privacyData.shareReferences`). The address is never given.
- **Photo.** The card says one of three things: not added, shown when both families agree, or the family does not want to show it. The picture and its address are never public.
- **Fee 0.** No receipt, no Finance email and no queue item. The file stays in the case register ("free" filter) and adds nothing to revenue. Members free and others paying, with payment needed before contacts, is one setting in Admin, Settings, Fees, Matrimonial. Fees already given to a file do not change.
- **Office file (print).** Photo and CNIC open on the page, height in feet, who recorded the agreement, one line per preference, and plain payment words.
- **WhatsApp.** The office email and the share page have a ready message and one button. A person presses send; nothing is posted to a group by itself.
