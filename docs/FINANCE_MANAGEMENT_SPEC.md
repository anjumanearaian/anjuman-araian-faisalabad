# Finance and Accounts Management 2.0: technical specification
GOV-01/02/04/05/06/09/11/12 | AEA-68 | 23 December 2026 | Target: `/admin/finance`

## Source of truth
`FinanceTransaction` (posted rows) is the only ledger. `FinanceInternalTransfer` (confirmed rows) moves money between accounts. `PaymentSubmission` holds payments waiting for review. `RevenueRecord` is old reference data. No table, column or migration is added by this change.

## Calculation rules (`backend/lib/financeCalc.ts`)
| Rule | Detail |
| --- | --- |
| Exact money | Each stored amount is turned into whole paisa, then added as an integer |
| Counted | Only `status = posted` ledger rows. Pending, rejected, archived and old reference rows never count |
| Order | Pakistan calendar day, then ledger serial number. A late entry takes its place by its own date |
| Running balance | Worked out over the full ledger before any filter, sort or page is applied |
| Opening balance | Balance of everything before the start date |
| Transfers | Shown in an account's own statement. Never income or expense for the Anjuman |
| Refund or correction | A debit or credit adjustment, counted once |
| Other currencies | Pending foreign payments are counted, not added to the rupee total |

Credit (+) is money received and Debit (-) is money paid. This is the office cash register view, not double-entry bookkeeping.

## API (all need a finance role on the server)
| Route | Use |
| --- | --- |
| `GET /api/finance/overview` | Dashboard |
| `GET /api/finance/statement` | Ledger table: filters, sorting, pages, running balance |
| `GET /api/finance/reconciliation` | Account match and nine read-only checks |
| `GET /api/finance/audit-trail` | Finance audit log, 25 to a page |
| `POST /api/finance/report` | Preview (`json`), `xlsx`, `pdf`, and `csv` for transaction lists |

The preview and all files are drawn from one report object (`backend/lib/financeReports.ts`). Every download gets a report number and one `report_exported` line in `FinanceAuditLog`; if that line cannot be saved, no file is given. Text that a spreadsheet could run as a formula is made plain text.

## Known limits
- `amount` is stored as a floating-point column. Totals are exact to the paisa, but changing the column to a decimal type needs its own approved migration.
- A posted entry is still corrected in place by a Super Admin with a reason and a full before/after audit record. A separate reversal entry linked to the original needs a new column and approval step.
- A pending transfer is checked against the balance when it is created, not again when it is confirmed.
- The built-in PDF font has no Urdu letters. They print as "?", with a note on the page. Excel and CSV show them.
- Bank and cash count figures typed on the Reconciliation page are not stored.

## Tests
`npm run test:finance` (figures and files, synthetic data) and `test_finance_figures_agree` in `tests/independent-e2e` (real API and PostgreSQL in CI).

## Rollback
Revert the pull request. There is no data to undo.
