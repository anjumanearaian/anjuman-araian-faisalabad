// GOV-04/11: finance calculation and report files. Synthetic records only; no database, no network.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const esbuild = require("esbuild");
const XLSX = require("xlsx");

const out = path.join(__dirname, `.finance-calc-${process.pid}.cjs`);
esbuild.buildSync({
  stdin: { contents: 'export * from "./lib/financeCalc"; export * from "./lib/financeReports"; export * from "./lib/financeReportFiles"; export * from "./lib/financeReportPdf";', resolveDir: path.join(__dirname, "../backend"), loader: "ts" },
  bundle: true, platform: "node", format: "cjs", external: ["xlsx"], outfile: out, logLevel: "error",
});
let F;
try { F = require(out); } finally { fs.rmSync(out, { force: true }); }

const BANK = "acc-bank", CASH = "acc-cash";
const accounts = [
  { id: BANK, name: "Synthetic Bank", kind: "organization_account", accountLabel: "0001", isActive: true },
  { id: CASH, name: "Synthetic Cash", kind: "cash", accountLabel: null, isActive: true },
];
let serial = 0;
const entry = (day, direction, amount, extra = {}) => {
  serial++;
  return { id: `e${serial}`, source: "ledger", serialNo: serial, transactionNo: `TX-${serial}`, type: direction === "debit" ? "expense" : "revenue", direction, amount,
    category: direction === "debit" ? "Office Expense" : "Annual Membership Fee", partyName: `Person ${serial}`, status: "posted", transactionDate: `${day}T00:00:00Z`,
    custodianId: BANK, receiptNo: direction === "debit" ? null : `RCPT-${serial}`, voucherNo: direction === "debit" ? `EXP-${serial}` : null, ...extra };
};
const entries = [
  entry("2026-09-10", "credit", 1000),
  entry("2026-09-12", "credit", 3000, { category: "Life Membership Fee", custodianId: CASH }),
  entry("2026-10-01", "credit", 12000, { category: "Executive Committee Contribution", partyName: '=HYPERLINK("http://bad.invalid","x")' }),
  entry("2026-10-05", "debit", 2500, { description: "+cmd|' /C calc'!A0" }),
  entry("2026-11-02", "credit", 5000, { category: "Donation", custodianId: null, partyName: "ارائیں" }),
  entry("2026-09-20", "debit", 500, { partyName: "Entered late" }),                    // recorded last, dated September
  entry("2026-10-02", "credit", 99999, { status: "void" }),                            // archived
  { ...entry("2026-10-03", "credit", 77777), source: "legacy" },                       // old reference row
];
const transfers = [
  { id: "t1", transferNo: "TRF-1", fromCustodianId: BANK, toCustodianId: CASH, amount: 4000, status: "confirmed", transferDate: "2026-10-10T00:00:00Z" },
  { id: "t2", transferNo: "TRF-2", fromCustodianId: BANK, toCustodianId: CASH, amount: 700, status: "pending", transferDate: "2026-10-11T00:00:00Z" },
  { id: "t3", transferNo: "TRF-3", fromCustodianId: CASH, toCustodianId: BANK, amount: 900, status: "cancelled", transferDate: "2026-10-12T00:00:00Z" },
];
const period = (from, to) => ({ from: from ? new Date(from + "T00:00:00+05:00") : null, until: to ? new Date(Date.parse(to + "T00:00:00+05:00") + 86400000) : null });

// Exact money
assert.equal(F.toPaisa(1.005), 101);
assert.equal(F.toPaisa(0.1) + F.toPaisa(0.2), F.toPaisa(0.3));
assert.equal(F.buildStatement(Array.from({ length: 1000 }, (_, i) => entry("2026-01-01", "credit", 0.1, { id: "c" + i })), []).closing, 10000);
assert.throws(() => F.toPaisa("abc"));
assert.throws(() => F.toPaisa(NaN));

// Totals: archived, legacy and transfers do not count
const all = F.buildStatement(entries, transfers);
assert.deepEqual([all.opening, all.credits, all.debits, all.closing], [0, 2100000, 300000, 1800000]);
// Late entry sits in its own date and later balances include it
assert.deepEqual(all.lines.map((l) => l.balance), [100000, 400000, 350000, 1550000, 1300000, 1800000]);
assert.equal(all.lines[2].entry.partyName, "Entered late");

// Period: opening + movement = closing, and the balances are the same balances
const october = F.buildStatement(entries, transfers, "all", period("2026-10-01", "2026-10-31"));
assert.deepEqual([october.opening, october.credits, october.debits, october.closing], [350000, 1200000, 250000, 1300000]);
assert.deepEqual(october.lines.map((l) => l.balance), [1550000, 1300000]);
// Pakistan calendar day: 30 Sep 20:00 UTC is 1 October in Pakistan
const night = [entry("2026-09-30", "credit", 10, { transactionDate: "2026-09-30T20:00:00Z" })];
assert.equal(F.pktDay(night[0].transactionDate), "2026-10-01");
assert.equal(F.buildStatement(night, [], "all", period("2026-10-01", "2026-10-01")).credits, 1000);
assert.equal(F.buildStatement(night, [], "all", period(null, "2026-09-30")).credits, 0);

// Accounts: only confirmed transfers move money, and accounts add up to the ledger
const totals = F.accountTotals(accounts, entries, transfers);
assert.deepEqual(totals.map((a) => [a.name, a.closing]), [["Synthetic Bank", 600000], ["Synthetic Cash", 700000], ["Not linked to an account", 500000]]);
assert.equal(totals.reduce((s, a) => s + a.closing, 0), all.closing);
assert.equal(F.buildStatement(entries, transfers, { accountIds: [BANK, CASH] }).lines.some((l) => l.kind === "transfer"), false);

// Months include empty ones and end at the closing balance
const months = F.monthlyTotals(all, "2026-09", "2026-12");
assert.deepEqual(months.map((m) => [m.month, m.credits, m.debits, m.closing]), [["2026-09", 400000, 50000, 350000], ["2026-10", 1200000, 250000, 1300000], ["2026-11", 500000, 0, 1800000], ["2026-12", 0, 0, 1800000]]);
assert.equal(F.monthlyTotals(all, "2026-11", "2026-12")[0].closing, 1800000);

// Refund as a debit adjustment lowers the balance once
const refund = [...entries, entry("2026-11-05", "debit", 1000, { type: "adjustment", category: "Annual Membership Fee" })];
assert.equal(F.buildStatement(refund, transfers).closing, 1700000);

// Checks find problems and change nothing
const payment = (id, extra) => ({ id, status: "approved", amount: 1000, currency: "PKR", financeTransactionId: "e1", payerName: "Payer " + id, category: "Annual Membership Fee", senderName: "S", sourceType: "membership", submittedAt: "2026-09-10T00:00:00Z", ...extra });
const submissions = [payment("p1"), payment("p2"), payment("p3", { financeTransactionId: null }), payment("p4", { financeTransactionId: "e7" }), payment("p5", { financeTransactionId: "e2" }), payment("p6", { status: "pending", financeTransactionId: null }), payment("p7", { status: "pending", financeTransactionId: null, currency: "USD", amount: 50 }), payment("p8", { status: "rejected", financeTransactionId: null })];
const before = JSON.stringify([entries, transfers, submissions]);
const result = F.reconciliationChecks({ accounts: totals, entries, transfers, submissions });
assert.equal(result.difference, 0);
const found = Object.fromEntries(result.checks.map((c) => [c.key, c.count]));
assert.deepEqual(found, { unassigned: 1, missing_ledger: 1, archived_ledger: 1, amount_changed: 1, shared_ledger: 1, possible_duplicate: 0, missing_number: 0, negative_account: 0, pending_transfer: 1 });

// Reports
const make = (report, extra = {}) => F.buildReport({ entries, transfers, submissions, accounts, audit: [{ createdAt: "2026-10-01T00:00:00Z", action: "created", actorName: "Tester", reason: "", reference: "RCPT-1" }] },
  { report, reference: "TEST-1", generatedAt: new Date("2026-12-23T00:00:00Z"), generatedBy: "Tester", period: {}, ...extra });
const value = (r, label) => r.summary.find((s) => s.label === label).paisa;
const column = (r, s, key) => { const i = r.sections[s].columns.findIndex((c) => c.key === key); return r.sections[s].rows.map((row) => row[i]); };
for (const key of F.REPORT_KEYS) {
  const r = make(key, { period: period("2026-01-01", "2026-12-31"), ids: key === "selected" ? ["e1", "e4"] : undefined });
  assert.equal(before, JSON.stringify([entries, transfers, submissions]), key + " must not change records");
  const book = XLSX.read(F.reportToXlsx(r), { cellNF: true, cellFormula: true });
  assert.equal(book.SheetNames.length, r.sections.length + 1);
  assert.equal(F.reportToPdf(r).subarray(0, 5).toString(), "%PDF-");
  for (const section of r.sections) for (const row of section.rows) assert.equal(row.length, section.columns.length, `${key}: ${section.title}`);
}
const ledger = make("general-ledger");
assert.equal(value(ledger, "Closing balance"), 1800000);
assert.equal(column(ledger, 0, "credit").reduce((a, b) => a + (b || 0), 0) + column(ledger, 0, "debit").reduce((a, b) => a + (b || 0), 0), all.net);
const selected = make("selected", { ids: ["e1", "e4"] });
assert.deepEqual(column(selected, 0, "balance"), [100000, 1300000], "selected rows keep their true ledger balance");
assert.equal(value(selected, "Net of this list"), -150000);
const mixed = make("selected", { ids: ["e1", "e7", "e8"] });
assert.deepEqual([mixed.sections[0].rows.length, mixed.sections[1].rows.length, value(mixed, "Net of this list")], [1, 2, 100000]);
assert.deepEqual(column(make("archived"), 0, "status"), ["archived", "old reference"]);
assert.equal(value(make("membership"), "Net membership fees"), 1600000);
assert.equal(value(make("pending"), "Pending rupee payments"), 100000);
assert.equal(value(make("cash-book"), "Closing balance"), 700000);
assert.equal(value(make("bank"), "Closing balance"), 600000);
const counted = make("reconciliation", { statementBalances: { [BANK]: 5900.5 } });
assert.deepEqual(column(counted, 0, "difference"), [-9950, null, null]);
assert.throws(() => F.toPaisa(Infinity));

// Excel: real numbers, signs, working SUM, safe text, real dates
const book = XLSX.read(F.reportToXlsx(ledger), { cellNF: true, cellFormula: true });
const sheet = book.Sheets["General Ledger"], header = XLSX.utils.sheet_to_json(sheet, { header: 1 })[0];
const col = (label) => XLSX.utils.encode_col(header.findIndex((h) => String(h).startsWith(label)));
const cells = (label) => ledger.sections[0].rows.map((_, i) => sheet[`${col(label)}${i + 2}`]);
assert.ok(cells("Balance").every((c) => c.t === "n"));
assert.equal(cells("Credit").filter(Boolean).reduce((s, c) => s + c.v, 0), 21000);
assert.equal(cells("Debit").filter(Boolean).reduce((s, c) => s + c.v, 0), -3000);
assert.match(sheet[`${col("Credit")}${ledger.sections[0].rows.length + 3}`].f, /^SUM\(/);
assert.equal(sheet[`${col("Credit")}${ledger.sections[0].rows.length + 3}`].v, 21000);
assert.equal(cells("Date")[0].t, "n");
assert.ok(cells("Name").every((c) => c.t === "s" && !c.f && !/^[=+\-@]/.test(c.v)));
assert.ok(cells("Name").some((c) => c.v === "ارائیں"));

// CSV: same figures, plain numbers, no formula can start a cell
const csv = F.reportToCsv(ledger).toString("utf8");
assert.ok(csv.startsWith("\uFEFF"));
assert.ok(!/(^|,)"[=+\-@]/m.test(csv));
assert.ok(csv.includes(`"'=HYPERLINK(""http`) && csv.includes(`"'+cmd`));
assert.ok(csv.includes(",-2500.00,13000.00"));
for (const risky of ["=1+1", "+1", "-1", "@x", "\t=1", "\r\n=1"]) assert.ok(F.safeText(risky).startsWith("'"));
assert.equal(F.safeText("Ali - Bank"), "Ali - Bank");

// PDF: same closing balance, all pages closed, text stays on the page
const long = Array.from({ length: 160 }, (_, i) => entry("2026-06-01", "credit", 1000, { id: "L" + i, partyName: "Synthetic Person With A Rather Long Name " + i }));
const pdf = F.reportToPdf(F.buildReport({ entries: long, transfers: [], submissions: [], accounts }, { report: "general-ledger", reference: "TEST-2", generatedAt: new Date(), generatedBy: "Tester", period: {} })).toString("latin1");
const pageCount = (pdf.match(/\/Type \/Page /g) || []).length;
assert.ok(pageCount > 3 && pdf.includes(`(Page ${pageCount} of ${pageCount})`));
assert.ok(pdf.includes("(Rs. 160,000.00)") && pdf.includes("(+160,000.00)") && pdf.includes("Finance Secretary"));
for (const [, x, y] of pdf.matchAll(/ Tf ([\d.-]+) ([\d.-]+) Td/g)) assert.ok(+x >= 30 && +x < 812 && +y >= 20 && +y < 595, `text at ${x},${y}`);

// Source contracts: finance roles on every route, no write except the export audit line
const route = fs.readFileSync(path.join(__dirname, "../backend/routes/financeReports.ts"), "utf8");
const routes = route.match(/router\.(get|post)\([^,]+,[^,]+,/g);
assert.equal(routes.length, 5);
assert.ok(routes.every((r) => r.includes("requireFinanceAdmin")));
assert.deepEqual(route.match(/prisma\.\w+\.(create|update|delete|upsert)\w*/g), ["prisma.financeAuditLog.create"]);
console.log("PASS: finance totals, running balance, accounts, reconciliation, and Excel / CSV / PDF figures agree.");
