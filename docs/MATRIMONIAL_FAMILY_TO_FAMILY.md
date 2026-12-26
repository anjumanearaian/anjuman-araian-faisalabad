# Matrimonial: family to family (owner decision, 25 December 2026)

GOV-02/03/06/09/14. Replaces the office step between two families and the Yes/No question about sharing.

| Subject | Rule | Where |
| --- | --- | --- |
| Who can send a file | The candidate (18+), or a close relative of a candidate who is 18+. Nephew and niece are in the list. Under 18 is refused. | `matrimonialGuardian.ts` |
| Declaration | Version `AEA-HALF-3`. The second line depends on who signs: the candidate, or a relative who asked the candidate and takes responsibility under the own name. | `matrimonialAffidavit.ts` (server and form identical) |
| Publishing the basic facts | Told, not asked. The signed declaration authorises the Anjuman. The server writes the record (`sharingAnswer.basis = "declaration"`, notice `2026-12-25-v5`). Name, photo, number, address, CNIC, CV, income and references are never public. The family can hide or close its file. Files that answered "no" earlier keep that until they are sent again with the new declaration. | `submit` route, `matrimonialCard.ts`, `SharingNotice` |
| Request | Goes straight to the other family (`awaiting_target`) with an email. When the other file has no account, the office tells that family (`pending_admin`). At most 10 a day. | `POST /match-requests` |
| Yes | Both families see each other's biodata, number (when both chose so) and references. | `PATCH /match-requests/:id/respond`, `biodataDetails` |
| History | Both families keep the record, also after a file is hidden or closed. Then only the code and the dates are shown. The office sees every request in its list by itself. | `GET /match-requests/mine`, Admin, Matrimonial, Interests |
| Photos | 1 to 5. Three answers: every family we approve (`mutual_interest`), we decide for each family (`ask_each`), only the office (`admin_only`). They open together, when both families allow it. Each side can close them again for one family. Each decision is a dated row in `FamilyIntroEvent`. | `photosAgreed`, `POST /match-requests/:id/photos` |
| Face in the middle | The family taps the face; only its place is saved (`profileData.photoFocus`). The photo is not changed. | `PhotoFrame.tsx` |
| CV | Optional private file (`profileData.cvUrl`). Only the family and the office can open it. | `private-file` route |
| References | Two are required. The Anjuman does not check them. | form, declaration |
| Lawyers | The Anjuman only shows its list (name, city, phone). No file goes to a lawyer. | `LawyerList.tsx`, `referral-options` |
| Shared text | One text (`rishtaText.ts`) for WhatsApp, Facebook, mails and the office. It says that a profile is available on the platform, height in feet and inches, the wanted area, no weight, no colour emojis. | `backend/lib/rishtaText.ts` |
| Words | No candidate is called "verified" on pages for families, cards or shared text. A test checks it. | `tests/matrimonial-affidavit-card-fee.cjs` |
| Biodata and PDF | `/matrimonial/biodata/:id` for the family, `/matrimonial/requests/:requestId` for an approved family. Print or save as PDF, 14 pt. Office PDFs are larger too. | `Biodata.tsx`, `matrimonialPdf.ts`, `officePdfHtml.ts` |
| One page | `/matrimonial` holds the family's files and the list of profiles. `/rishtas` and `/matrimonial/profiles` open the same page. With more than one file, each closed file is one line. | `MatrimonialMemberOnlyPage.tsx`, `RishtaList.tsx` |
| PDF file, WhatsApp | The live host has no PDF program, so the old buttons could never become active. The browser now makes the file itself (`sheetPdf.ts`), also for the office documents. Photo and number are on it only when the family ticks that. References are never on it. | `BiodataShare.tsx` |

No database migration is needed: existing tables and JSON fields are used.

- **Interested families.** The Matrimonial page and the member portal (My Rishta) show the own files and, below them, who asked, who accepted and whom the family asked. Only the number of families that saved a file is told, never who they are (GOV-06, GOV-09).
