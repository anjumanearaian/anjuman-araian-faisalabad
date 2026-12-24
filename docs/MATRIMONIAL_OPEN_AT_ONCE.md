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
