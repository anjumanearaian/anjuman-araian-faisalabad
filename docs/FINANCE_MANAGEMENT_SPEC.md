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

## Fees and approval (AEA-68, GOV-02/03/04/05/09/11/14)
| Fee | The one current record | Written by |
| --- | --- | --- |
| Membership categories | `SiteSettings.membershipTiers` | `backend/lib/membershipFeeSchedule.ts`, on approval only |
| Executive Member contribution | `FinanceHead` "Executive Committee Annual Contribution" | the same approval |
| Business listing packages | `FinanceHead` "Business Directory ... Listing" (amount, benefits) | the same approval |
| Matrimonial | newest `fee_policy_approved_v1` in `MatrimonialAuditLog` | `backend/lib/matrimonialFeePolicy.ts`, on approval only |

- `GET/POST /api/fees` shows, proposes, approves, returns and withdraws. Settings and Finance use the same route and the same screen parts. `PUT /api/settings` ignores fees. A fee-linked finance head cannot be edited in Finance.
- Admin and Super Admin can propose in Settings, without a code change. A proposal needs a different Finance Secretary or Super Admin. The existing `AEA_FINANCE_SINGLE_SUPER_ADMIN` exception is unchanged and off unless configured.
- With `AEA_FINANCE_SINGLE_SUPER_ADMIN=true` (one person runs the office) the Super Admin's own fee change is proposed and approved in one step. Both entries, the name and the reason stay in the audit trail, marked `single_super_admin`. Every other role still needs a different approver.
- Each package decides, from Admin, its place in the directory, stars (package level, not reviews), the Approved Business mark, social media links and the sponsor logo. Basic is a directory window only.
- Stars also choose the business card design: none is simple, 1 to 4 is premium with a scan code, 5 is the luxury gold card.
- Coupons need an approved business, a package that allows them and open dates; the server checks all three. Coupons do not touch fees, receipts or the ledger. Every change is written to the business audit history.
- Business packages have a member price and a non-member price. The server gives the member price only to a signed-in approved member, or to a member number the office enters. The price quoted for a listing stays until its package is changed.
- Proposals, decisions and earlier fees stay in the append-only audit tables. No table, column or migration is added.
- A free matrimonial period is kept beside the normal fee, never over it, so the normal fee returns by itself (Asia/Karachi dates). Existing case fees do not change.
- A member who paid the fee in force after applying is still fully paid when the fee later changes.
- Added categories have a permanent code (`c_...`, or `overseas_c_...` for US dollars) and their own income head. They are archived, never deleted.
- Saved lists from before this change keep Annual Rs 1,000 and Lifetime Rs 3,000, which the site already forced. The matrimonial proposal that was waiting stays waiting.
- Limit: a membership category with no fee is not supported, because approval, card and receipt rules need a verified payment.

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
