# People and access, and the audit of 24 December 2026

GOV-01, GOV-05, GOV-09, GOV-14.

## Who may open what
- Admin, "People and access" (`/admin/users`), is only for a Super Admin.
- A person gets an own account. Under "I choose the powers" every power of the nine parts is one switch, on or off: see, add and correct, approve or reject, remove. A part shows only powers it has. The list is `backend/lib/officeAreas.ts`.
- The fixed roles (Super Admin, Admin, Finance Secretary, Assistant Finance Secretary and the older managers) keep their rights. Limits exist only for the role `admin`; they can only take away, never add.
- What decides about a record (status, showing, payment, verification) needs "approve", also when it is sent inside an ordinary form.
- Always only the Super Admin: see `ONLY_SUPER_ADMIN`.
- One gate (`officeGate`) stands in front of every address. An address without a part is refused for a limited account. `tests/office-access.cjs` reads all addresses and fails when a new one has no part.
- A change counts at the next request. Switching off, "Sign out everywhere" and a new password end old sign-ins.
- Every change is in `GovernanceAuditLog`, module `office_accounts`. Passwords are never written there. Accounts are not deleted. The last Super Admin cannot be removed, and nobody can switch off the own account.

## Release order
1. Apply `20261225090000_office_access` (adds one table, turns on row security for two finance tables, fixes the search path of two functions; no row is changed or deleted).
2. Deploy. The older version keeps working with the new table, so a return to it needs no database step.

## Audit result
Corrected in this release: account changes had no history and an account could not be switched off; a new password left old sign-ins open; office lists of rishta files and businesses stopped at 100; a shared rishta said "Verified" before the office had checked it; two finance tables had no row security; text below 14 pixels on many screens.

Left for the owner, because they are office decisions: the matrimonial fee period, the people who get alerts for new files, the open Demo file AAF-MAT-C09311BF, member ARA-2026-00036 (payment marked as sent, but no slip in Finance).

Known and harmless: the database rule `messages_payload_exclusive` is not validated for old rows; new rows are checked. `MatrimonialConnection` exists in production but has no migration in this repository, so its list answers with an error in the test database only.

## Business buttons on the home page
"Go to Business directory", "Go to Discount coupons" and "Go to Araian Bazaar" follow Settings, "Open and close". A closed part loses its button and all its pages for visitors; the office keeps working on it in Admin.

## Also in this release (25 December 2026)

Apply `20261225150000_heard_about_and_child_gender` after `20261225090000_office_access` and before the website is deployed. It only adds: one allowed kind in the anonymous totals, `MemberChild.gender`, `Member.country` (everyone on record: Pakistan).

| Part | Rule | Where |
|---|---|---|
| Birthdays | The daily job writes to the member, to the family of a child, and once a day to the office. It needs `CRON_SECRET` on the server; without it every run is refused. It is called at 9:00 in the morning (Pakistan) on `/api/__proxy__automation__daily-membership`; the address with slashes does not open on Vercel. | `backend/serverless/memberAutomation.ts` |
| Cards | Birthday and condolence cards are drawn on the office's own device. No year and no age. | `src/app/lib/greetingImage.ts`, `CardsToday.tsx` |
| How people heard | One optional question on five forms, one list of answers. Only totals are kept, except on a member's own record. | `backend/lib/heardAbout.ts` |
| Master files | All members and all accounts as CSV with the member number. Super Admin only. | `backend/routes/dataHub.ts` |
| Overseas | A country opens by itself when an approved member lives there. Private members are only counted. The contact person comes from the chapter and also shows on Contact Us. | `backend/lib/overseasCountries.ts` |
| Google sign-in | Set only `GOOGLE_CLIENT_ID` (a Google "Web application" client for `https://anjumanearaian.org` and `https://www.anjumanearaian.org`). Members: the same account as the email code. Office: only an existing office account with exactly that Gmail or Workspace address; nothing is ever made by Google sign-in. No secret is needed. | `backend/lib/googleSignIn.ts`, `GoogleButton.tsx` |
| Pop-up | Only on the home page, so a shared link or a form opens straight away. | `Layout.tsx` |

## Overseas fee in dollars (GOV-04, GOV-05)

- The fee of an overseas category stays in dollars in Fees. The form shows it with its rupees at the rate of the day.
- The rate comes once a day from a free public list (`backend/lib/dollarRate.ts`), with a second list behind it. A jump of more than 15% is not used. Without a rate for a week, only the dollars show.
- The office can write its own rate for today in Fees. The change is in the finance audit list.
- Each payment keeps the rate of its own day in its description. The finance officer sees that amount in rupees, compares it with the slip and approves. The rupee book stays in rupees.
- `/member/register?country=Canada` opens the form for that country. The overseas page makes this link.
