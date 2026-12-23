import {
  AccountTotal, FinanceEntry, FinanceScope, FinanceSubmission, FinanceTransfer, Period, Statement, StatementLine,
  accountTotals, buildStatement, categoryTotals, isCounted, isDebit, monthlyTotals, pktDay, reconciliationChecks, toPaisa,
} from "./financeCalc";

// GOV-04/09/12: one report model. The screen preview, Excel, CSV and PDF are all drawn from the same
// object, so an exported figure is always the figure shown on the website.

export const REPORT_TITLES = {
  "general-ledger": "General Ledger",
  "selected": "Selected Transactions",
  "income": "Income Statement",
  "expense": "Expense Statement",
  "membership": "Membership Fee Report",
  "cash-book": "Cash Book",
  "bank": "Bank Account Statement",
  "transfers": "Internal Transfers Report",
  "monthly": "Monthly Finance Report",
  "annual": "Annual Finance Report",
  "accounts": "Account-wise Report",
  "pending": "Pending Verification Report",
  "reconciliation": "Audit and Reconciliation Report",
  "archived": "Records Outside the Balance",
} as const;
export type ReportKey = keyof typeof REPORT_TITLES;
export const REPORT_KEYS = Object.keys(REPORT_TITLES) as [ReportKey, ...ReportKey[]];
/** Reports made of one plain list of transactions. CSV has no place for several tables. */
export const CSV_REPORTS: ReportKey[] = ["general-ledger", "selected", "archived"];

export type Cell = string | number | null;
/** Money cells hold signed whole paisa. `detail` columns appear in Excel and CSV, not on the PDF page. */
export type ReportColumn = { key: string; label: string; type: "text" | "date" | "money" | "count"; width: number; detail?: boolean };
export type ReportSection = { title: string; columns: ReportColumn[]; rows: Cell[][]; totals?: Cell[] };
export type FinanceReport = {
  key: ReportKey; title: string; reference: string; period: string; scope: string; generatedAt: string; generatedBy: string;
  summary: Array<{ label: string; paisa: number }>; sections: ReportSection[]; notes: string[]; rowCount: number;
};

export type ReportData = {
  entries: FinanceEntry[]; transfers: FinanceTransfer[]; submissions: FinanceSubmission[];
  accounts: Array<{ id: string; name: string; kind: string; accountLabel?: string | null; isActive: boolean }>;
  audit?: Array<{ createdAt: Date | string; action: string; actorName: string | null; reason: string; reference: string }>;
};
export type ReportRequest = {
  report: ReportKey; reference: string; generatedAt: Date; generatedBy: string;
  period: Period; accountId?: string | null;
  match?: (entry: FinanceEntry) => boolean; filterText?: string; ids?: string[];
  statementBalances?: Record<string, number>;
};

const shortDate = (day: string) => day.split("-").reverse().join("/");
const words = (value: unknown) => String(value ?? "").replace(/_/g, " ");

export function periodText(period: Period): string {
  const from = period.from ? shortDate(pktDay(period.from)) : null;
  const to = period.until ? shortDate(pktDay(new Date(period.until.getTime() - 1))) : null;
  return from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Up to ${to}` : "All dates";
}

const LEDGER_COLUMNS: ReportColumn[] = [
  { key: "serial", label: "S.No.", type: "text", width: 34 },
  { key: "date", label: "Date", type: "date", width: 52 },
  { key: "reference", label: "Transaction No.", type: "text", width: 88, detail: true },
  { key: "party", label: "Name", type: "text", width: 118 },
  { key: "member", label: "Member No.", type: "text", width: 62 },
  { key: "category", label: "Head", type: "text", width: 104 },
  { key: "document", label: "Receipt / Voucher", type: "text", width: 88 },
  { key: "method", label: "Method", type: "text", width: 56 },
  { key: "account", label: "Account", type: "text", width: 82 },
  { key: "bankReference", label: "Bank Reference", type: "text", width: 80, detail: true },
  { key: "cashBook", label: "Cash Book No.", type: "text", width: 60, detail: true },
  { key: "remarks", label: "Remarks", type: "text", width: 140, detail: true },
  { key: "status", label: "Status", type: "text", width: 60, detail: true },
  { key: "credit", label: "Credit (+)", type: "money", width: 62 },
  { key: "debit", label: "Debit (-)", type: "money", width: 62 },
  { key: "balance", label: "Balance", type: "money", width: 66 },
];

function ledgerRow(line: StatementLine, accountNames: Map<string, string>): Cell[] {
  const e = line.entry, t = line.transfer;
  const name = (id?: string | null) => (id ? accountNames.get(id) || "Unknown account" : "Not linked");
  // An unused side is empty, not zero, so a filter or COUNT in Excel stays correct.
  const amounts: Cell[] = [line.credit || null, line.debit ? -line.debit : null, line.balance];
  if (t) return ["TRF", line.day, t.transferNo, `${name(t.fromCustodianId)} to ${name(t.toCustodianId)}`, "", "Internal transfer", t.transferNo,
    t.paymentMethod || "", name(line.credit ? t.toCustodianId : t.fromCustodianId), t.externalReference || "", "", t.remarks || "", "confirmed", ...amounts];
  return [String(e!.serialNo ?? ""), line.day, e!.transactionNo, e!.partyName, e!.member?.memberNo || "", e!.category,
    e!.receiptNo || e!.voucherNo || "", e!.paymentMethod || "", name(e!.custodianId), e!.externalReference || "", e!.cashBookNo || "",
    String(e!.description || "").replace(/\s+/g, " ").trim(), "posted", ...amounts];
}

function ledgerSection(title: string, lines: StatementLine[], names: Map<string, string>): ReportSection {
  const credits = lines.reduce((s, l) => s + l.credit, 0), debits = lines.reduce((s, l) => s + l.debit, 0);
  const totals: Cell[] = LEDGER_COLUMNS.map((c) => (c.key === "party" ? "Total" : c.key === "credit" ? credits : c.key === "debit" ? (debits ? -debits : 0) : null));
  return { title, columns: LEDGER_COLUMNS, rows: lines.map((l) => ledgerRow(l, names)), totals };
}

/** Archived entries and old reference rows. Listed for the record, never added to a balance. */
function outsideSection(entries: FinanceEntry[], names: Map<string, string>): ReportSection {
  const lines = entries.map((entry): StatementLine => {
    const paisa = toPaisa(entry.amount), debit = isDebit(entry);
    return { id: entry.id, kind: "entry", day: pktDay(entry.transactionDate), credit: debit ? 0 : paisa, debit: debit ? paisa : 0, balance: 0, entry };
  }).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const at = (key: string) => LEDGER_COLUMNS.findIndex((c) => c.key === key);
  return { title: "Not counted in the balance", columns: LEDGER_COLUMNS, rows: lines.map((line) => {
    const row = ledgerRow(line, names);
    row[at("balance")] = null;
    row[at("status")] = line.entry!.source === "legacy" ? "old reference" : "archived";
    if (line.entry!.source === "legacy") row[at("serial")] = "Old";
    return row;
  }) };
}

const HEAD_COLUMNS: ReportColumn[] = [
  { key: "head", label: "Head", type: "text", width: 300 },
  { key: "count", label: "Entries", type: "count", width: 70 },
  { key: "amount", label: "Amount", type: "money", width: 110 },
];
function headSection(title: string, lines: StatementLine[], side: "credit" | "debit"): ReportSection {
  const sign = side === "debit" ? -1 : 1, rows = categoryTotals(lines, side);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return { title, columns: HEAD_COLUMNS, rows: rows.map((r) => [r.category, r.count, sign * r.amount]), totals: ["Total", rows.reduce((s, r) => s + r.count, 0), total ? sign * total : 0] };
}

const statementSummary = (s: Statement) => [
  { label: "Opening balance", paisa: s.opening },
  { label: "Total receipts", paisa: s.credits },
  { label: "Total payments", paisa: s.debits ? -s.debits : 0 },
  { label: "Closing balance", paisa: s.closing },
];

function accountSection(rows: AccountTotal[], balances?: Record<string, number>): ReportSection {
  const money = (key: string, label: string, width = 82): ReportColumn => ({ key, label, type: "money", width });
  const columns: ReportColumn[] = [
    { key: "name", label: "Account", type: "text", width: 170 }, { key: "kind", label: "Type", type: "text", width: 90 },
    money("opening", "Opening"), money("receipts", "Receipts (+)"), money("payments", "Payments (-)"),
    money("in", "Transfers in (+)"), money("out", "Transfers out (-)"), money("closing", "Closing"),
  ];
  const minus = (n: number) => (n ? -n : 0);
  const values = (a: AccountTotal) => [a.opening, a.receipts, minus(a.payments), a.transfersIn, minus(a.transfersOut), a.closing];
  const sums = rows.reduce((t, a) => values(a).map((v, i) => t[i] + v), [0, 0, 0, 0, 0, 0]);
  const section: ReportSection = {
    title: "Balance by account", columns,
    rows: rows.map((a) => [a.label ? `${a.name} (${a.label})` : a.name, words(a.kind), ...values(a)]),
    totals: ["Total", "", ...sums],
  };
  if (balances && Object.keys(balances).length) {
    columns.push(money("statement", "Bank / cash count"), money("difference", "Difference"));
    section.rows.forEach((row, i) => {
      const id = rows[i].id, given = id != null && Object.prototype.hasOwnProperty.call(balances, id) ? toPaisa(balances[id]) : null;
      row.push(given, given == null ? null : given - rows[i].closing);
    });
    section.totals!.push(null, null);
  }
  return section;
}

export const isMembershipHead = (category: unknown) => /membership|executive/i.test(String(category || ""));

export function buildReport(data: ReportData, request: ReportRequest): FinanceReport {
  const names = new Map(data.accounts.map((a) => [a.id, a.name]));
  const { report, period } = request;
  const notes: string[] = [];
  let scope: FinanceScope = "all", scopeText = "All accounts";
  const byKind = (kinds: string[], label: string) => {
    const ids = data.accounts.filter((a) => kinds.includes(a.kind)).map((a) => a.id);
    if (!ids.length) notes.push(`No account of this type exists yet. Add it under Accounts and transfers to use this report.`);
    scope = { accountIds: ids };
    scopeText = label;
  };
  if (request.accountId === "unassigned") { scope = "unassigned"; scopeText = "Not linked to an account"; }
  else if (request.accountId) { scope = { accountIds: [request.accountId] }; scopeText = names.get(request.accountId) || "Unknown account"; }
  else if (report === "cash-book") byKind(["cash"], "All cash accounts");
  else if (report === "bank") byKind(["organization_account"], "All bank accounts");

  const statement = buildStatement(data.entries, data.transfers, scope, period);
  const chosen = request.ids ? new Set(request.ids) : null;
  const narrowed = Boolean(chosen || request.match);
  const wanted = statement.lines.filter((l) => (chosen ? chosen.has(l.id) : true) && (!request.match || (l.entry ? request.match(l.entry) : false)));
  let summary = statementSummary(statement);
  let sections: ReportSection[] = [];
  const total = (lines: StatementLine[], side: "credit" | "debit") => lines.reduce((s, l) => s + l[side], 0);

  const inside = (e: FinanceEntry) => {
    const time = new Date(e.transactionDate).getTime();
    return (!period.from || time >= period.from.getTime()) && (!period.until || time < period.until.getTime()) &&
      (!request.accountId || (request.accountId === "unassigned" ? !e.custodianId : e.custodianId === request.accountId));
  };

  switch (report) {
    case "archived":
      sections = [outsideSection(data.entries.filter((e) => !isCounted(e) && inside(e) && (!request.match || request.match(e)) && (!chosen || chosen.has(e.id))), names)];
      summary = [{ label: "Effect on balance", paisa: 0 }];
      notes.push("Archived entries and old reference records are kept for history only. They are not part of any total or balance.");
      break;
    case "general-ledger": case "selected": case "cash-book": case "bank":
      sections = [ledgerSection(REPORT_TITLES[report], wanted, names)];
      if (narrowed) {
        summary = [
          { label: "Receipts in this list", paisa: total(wanted, "credit") },
          { label: "Payments in this list", paisa: -total(wanted, "debit") || 0 },
          { label: "Net of this list", paisa: total(wanted, "credit") - total(wanted, "debit") },
          { label: "Closing balance, full ledger", paisa: statement.closing },
        ];
        notes.push(`This list shows ${chosen ? "selected" : "filtered"} transactions only${request.filterText ? ` (${request.filterText})` : ""}. The Balance column is the balance of the full ledger after each transaction.`);
      }
      if (report === "selected") {
        const outside = data.entries.filter((e) => !isCounted(e) && chosen?.has(e.id));
        if (outside.length) {
          sections.push(outsideSection(outside, names));
          notes.push("Some selected records are archived or old reference records. They are listed separately and are not added to the totals.");
        }
      }
      break;
    case "income": case "expense": {
      const side = report === "income" ? "credit" as const : "debit" as const;
      const lines = wanted.filter((l) => l.kind === "entry" && l[side] > 0);
      sections = [headSection(report === "income" ? "Receipts by head" : "Payments by head", lines, side), ledgerSection("Transactions", lines, names)];
      notes.push("Transfers between the Anjuman's own accounts are not income or expense and are not included.");
      break;
    }
    case "membership": {
      const lines = wanted.filter((l) => l.kind === "entry" && isMembershipHead(l.entry!.category));
      sections = [headSection("Fees by head", lines.filter((l) => l.credit > 0), "credit"), ledgerSection("Transactions", lines, names)];
      const refunds = total(lines, "debit");
      summary = [
        { label: "Fees received", paisa: total(lines, "credit") },
        { label: "Refunded or adjusted", paisa: refunds ? -refunds : 0 },
        { label: "Net membership fees", paisa: total(lines, "credit") - refunds },
      ];
      notes.push("Includes annual, life and other membership fees and Executive Committee contributions posted in the ledger. Old payments kept only as a membership record are not new money and are not included.");
      break;
    }
    case "monthly": case "annual": {
      sections = [headSection("Receipts by head", statement.lines, "credit"), headSection("Payments by head", statement.lines, "debit")];
      if (report === "annual" && period.from && period.until) {
        const months = monthlyTotals(statement, pktDay(period.from).slice(0, 7), pktDay(new Date(period.until.getTime() - 1)).slice(0, 7));
        sections.unshift({
          title: "Month by month",
          columns: [{ key: "month", label: "Month", type: "text", width: 160 }, { key: "credit", label: "Receipts (+)", type: "money", width: 110 }, { key: "debit", label: "Payments (-)", type: "money", width: 110 }, { key: "closing", label: "Closing balance", type: "money", width: 120 }],
          rows: months.map((m) => [m.month, m.credits, m.debits ? -m.debits : 0, m.closing]),
          totals: ["Total", statement.credits, statement.debits ? -statement.debits : 0, null],
        });
      }
      sections.push(accountSection(accountTotals(data.accounts, data.entries, data.transfers, period)));
      break;
    }
    case "accounts":
      sections = [accountSection(accountTotals(data.accounts, data.entries, data.transfers, period))];
      break;
    case "transfers": {
      const rows = data.transfers.filter((t) => {
        const time = new Date(t.transferDate).getTime();
        return (!period.from || time >= period.from.getTime()) && (!period.until || time < period.until.getTime());
      });
      const confirmed = rows.filter((t) => t.status === "confirmed").reduce((s, t) => s + toPaisa(t.amount), 0);
      sections = [{
        title: "Transfers between accounts",
        columns: [{ key: "no", label: "Transfer No.", type: "text", width: 130 }, { key: "date", label: "Date", type: "date", width: 60 }, { key: "from", label: "From", type: "text", width: 150 }, { key: "to", label: "To", type: "text", width: 150 }, { key: "status", label: "Status", type: "text", width: 70 }, { key: "amount", label: "Amount", type: "money", width: 90 }, { key: "remarks", label: "Remarks", type: "text", width: 120 }],
        rows: rows.map((t) => [t.transferNo, pktDay(t.transferDate), names.get(t.fromCustodianId) || "", names.get(t.toCustodianId) || "", t.status, toPaisa(t.amount), t.remarks || ""]),
      }];
      summary = [{ label: "Confirmed transfers", paisa: confirmed }];
      notes.push("Transfers move money between the Anjuman's own accounts. They do not change its total funds.");
      break;
    }
    case "pending": {
      const rows = data.submissions.filter((s) => s.status === "pending");
      const pkr = rows.filter((s) => String(s.currency || "PKR").toUpperCase() === "PKR");
      sections = [{
        title: "Payments waiting for verification",
        columns: [{ key: "date", label: "Submitted", type: "date", width: 60 }, { key: "payer", label: "Name", type: "text", width: 150 }, { key: "sender", label: "Sender on slip", type: "text", width: 130 }, { key: "head", label: "Head", type: "text", width: 130 }, { key: "source", label: "Source", type: "text", width: 80 }, { key: "ref", label: "Bank reference", type: "text", width: 100 }, { key: "currency", label: "Currency", type: "text", width: 50 }, { key: "amount", label: "Amount", type: "money", width: 80 }],
        rows: rows.map((s) => [pktDay(s.submittedAt), s.payerName, s.senderName || "", s.category, words(s.sourceType), s.transactionReference || "", String(s.currency || "PKR").toUpperCase(), toPaisa(s.amount)]),
      }];
      summary = [{ label: "Pending rupee payments", paisa: pkr.reduce((t, s) => t + toPaisa(s.amount), 0) }];
      notes.push("These payments are not in the ledger or in any balance until Finance approves them.");
      if (pkr.length !== rows.length) notes.push(`${rows.length - pkr.length} payment(s) in other currencies are listed but not added to the rupee total.`);
      break;
    }
    case "reconciliation": {
      const accounts = accountTotals(data.accounts, data.entries, data.transfers);
      const result = reconciliationChecks({ accounts, entries: data.entries, transfers: data.transfers, submissions: data.submissions });
      summary = [
        { label: "Ledger balance", paisa: result.ledgerBalance },
        { label: "Total of all accounts", paisa: result.accountsTotal },
        { label: "Difference", paisa: result.difference },
      ];
      sections = [accountSection(accounts, request.statementBalances), {
        title: "Checks",
        columns: [{ key: "check", label: "Check", type: "text", width: 250 }, { key: "result", label: "Result", type: "text", width: 60 }, { key: "count", label: "Records", type: "count", width: 50 }, { key: "amount", label: "Amount", type: "money", width: 90 }, { key: "items", label: "Records to review", type: "text", width: 310 }],
        rows: result.checks.map((c) => [c.label, c.state === "ok" ? "OK" : "Review", c.count, c.amount, c.items.slice(0, 6).join("; ") + (c.count > 6 ? `; and ${c.count - 6} more` : "")]),
      }];
      if (data.audit) sections.push({
        title: "Finance changes in this period",
        columns: [{ key: "date", label: "Date", type: "date", width: 60 }, { key: "action", label: "Action", type: "text", width: 160 }, { key: "ref", label: "Record", type: "text", width: 170 }, { key: "actor", label: "Done by", type: "text", width: 130 }, { key: "reason", label: "Reason", type: "text", width: 240 }],
        rows: data.audit.map((a) => [pktDay(a.createdAt), words(a.action), a.reference, a.actorName || "System", a.reason]),
      });
      notes.push("Balances and checks are as of the time this report was made. The period applies to the list of finance changes.");
      if (request.statementBalances && Object.keys(request.statementBalances).length) notes.push("Bank / cash count figures were typed in by the person who made this report. They are not saved in the ledger.");
      break;
    }
  }
  return {
    key: report, title: REPORT_TITLES[report], reference: request.reference, period: periodText(period), scope: scopeText,
    generatedAt: request.generatedAt.toISOString(), generatedBy: request.generatedBy, summary, sections, notes,
    rowCount: sections.reduce((n, s) => n + s.rows.length, 0),
  };
}
