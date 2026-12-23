# Version 5.2.0: Matrimonial service closing, 23 December 2026

Covers PR #146 to #152. References: GOV-02, GOV-03, GOV-04, GOV-06, GOV-09, GOV-11, GOV-12, AEA-MAT-03, AEA-MAT-04, AEA-068.

## Family side
- The candidate, a parent, brother or sister can fill and submit the form. No email or code from the candidate is needed; the person who submits accepts the declaration under their own name.
- Up to five photos in one step, with one Agree / Not agree answer.
- Two references on the last step, before the declaration. Only name and mobile number are required.
- Declaration in Urdu and English: the Anjuman only connects families; further checks are the family's own responsibility or their lawyer's.
- Pay now or pay later. The fee is separate from the CNIC check.
- Small profile without name, photo or phone number. Each profile has its own code, QR code and card. Scanning the card opens the small profile and allows an interest to be sent. The QR code never holds a phone number.
- Phone numbers are released only after the office forwards the interest, the other side accepts, and both sides have allowed contact.
- The family can report a marriage or stop the search, and give a rating.

## Office side
- The office checks the CNIC, the photo and the fee. Calls and reference checks are not required.
- Guided steps on each file: approve, show for matching, fee, close.
- Email and references on the office form are at the bottom and may be left empty.
- Marriages through the Anjuman are counted as couples, not as files.
- Fewer emails: match notices are grouped.

## Members and messages
- WhatsApp sending and Issue #68 audit defects (PR #147).
- Rishta alerts, document stamp, link thumbnails and fee-save feedback (PR #146).

## Database
Two additive migrations, no table or column removed:
- `20261223000000_matrimonial_profile_email_columns`
- `20261223040000_matrimonial_lookup_indexes`

## Checked
- All nine automatic checks passed on PR #152, including the browser, API and database run.
- Full walkthrough on a private copy with invented people: form, CNIC approval, fee, waiver, interest, acceptance, contact, closing, couple count.

## Not checked, or still open
- Real email delivery and a real phone camera were not tested by the automatic checks.
- One-click backup is not switched on. It needs a new public code from the Super Admin.
- Issue #68: requirements not ticked there remain open until each is verified.
- The declaration wording should be read by a lawyer.
