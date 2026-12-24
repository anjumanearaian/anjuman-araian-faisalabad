# People and access, and the audit of 24 December 2026

GOV-01, GOV-05, GOV-09, GOV-14.

## Who may open what
- Admin, "People and access" (`/admin/users`), is only for a Super Admin.
- A person gets an own account. "Only chosen parts" gives, for each of nine parts, No, See only or Work. The list is `backend/lib/officeAreas.ts`.
- The fixed roles (Super Admin, Admin, Finance Secretary, Assistant Finance Secretary and the older managers) keep their rights. Limits exist only for the role `admin`; they can only take away, never add.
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
