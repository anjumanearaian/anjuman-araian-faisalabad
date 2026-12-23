// GOV-04/09/11: the one calculation layer for finance. Dashboard, ledger, accounts, reconciliation
// and every Excel / CSV / PDF report take their figures from here, so they cannot disagree.
// Amounts are added as whole paisa (integers), never as decimals, so no rounding error builds up.

export type FinanceEntry = {
  id: string;
  source?: "ledger" | "legacy";
  serialNo: number | null;
  transactionNo: string;
  type: string;
  direction: string;
  category: string;
  partyName: string;
  amount: unknown;
  status: string;
  transactionDate: Date | string;
  custodianId?: string | null;
  [key: string]: any;
};

export type FinanceTransfer = {
  id: string;
  transferNo: string;
  fromCustodianId: string;
  toCustodianId: string;
  amount: unknown;
  status: string;
  transferDate: Date | string;
  [key: string]: any;
};

/** "all" is the whole Anjuman: transfers between its own accounts are not income or expense there. */
export type FinanceScope = "all" | "unassigned" | { accountIds: string[] };

export type StatementLine = {
  id: string;
  kind: "entry" | "transfer";
  day: string;
  credit: number;
  debit: number;
  balance: number;
  entry?: FinanceEntry;
  transfer?: FinanceTransfer;
};

export type Statement = {
  opening: number;
  credits: number;
  debits: number;
  net: number;
  closing: number;
  lines: StatementLine[];
};

export type Period = { from?: Date | null; until?: Date | null };

export function toPaisa(value: unknown): number {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) throw new Error("A finance record holds an amount that is not a number.");
  // toFixed first: 1.005 * 100 is 100.49999999999999 in binary floating point.
  const paisa = Math.round(Number((amount * 100).toFixed(4)));
  if (!Number.isSafeInteger(paisa)) throw new Error("A finance amount is too large to add safely.");
  return paisa === 0 ? 0 : paisa;
}

export const fromPaisa = (paisa: number) => paisa / 100;

const PKT_OFFSET_MS = 5 * 3600000;

/** Calendar day in Pakistan (UTC+5, no daylight saving), as YYYY-MM-DD. */
export function pktDay(value: Date | string): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) throw new Error("A finance record holds an invalid date.");
  return new Date(time + PKT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Only verified, posted ledger entries count. Archived and legacy reference rows never do. */
export const isCounted = (entry: Pick<FinanceEntry, "status" | "source">) =>
  entry.status === "posted" && entry.source !== "legacy";

export const isDebit = (entry: Pick<FinanceEntry, "direction">) => entry.direction === "debit";

const inPeriod = (time: number, period: Period) =>
  (!period.from || time >= period.from.getTime()) && (!period.until || time < period.until.getTime());

/**
 * Builds a statement in true date order. The balance after each line is worked out over every line
 * from the very first record, so it stays right for a chosen period, a filter, a page, or an entry
 * recorded late for an earlier date. Same-day lines follow the ledger serial number.
 */
export function buildStatement(entries: FinanceEntry[], transfers: FinanceTransfer[], scope: FinanceScope = "all", period: Period = {}): Statement {
  type Raw = Omit<StatementLine, "balance"> & { time: number; order: number; tie: string };
  const raw: Raw[] = [];
  const accounts = typeof scope === "object" ? new Set(scope.accountIds) : null;
  for (const entry of entries) {
    if (!isCounted(entry)) continue;
    if (accounts && !(entry.custodianId && accounts.has(entry.custodianId))) continue;
    if (scope === "unassigned" && entry.custodianId) continue;
    const paisa = toPaisa(entry.amount);
    raw.push({
      id: entry.id, kind: "entry", day: pktDay(entry.transactionDate), time: new Date(entry.transactionDate).getTime(),
      order: entry.serialNo ?? 0, tie: entry.id, credit: isDebit(entry) ? 0 : paisa, debit: isDebit(entry) ? paisa : 0, entry,
    });
  }
  if (accounts) for (const transfer of transfers) {
    if (transfer.status !== "confirmed") continue;
    const incoming = accounts.has(transfer.toCustodianId), outgoing = accounts.has(transfer.fromCustodianId);
    if (incoming === outgoing) continue; // outside this scope, or moved between two accounts inside it
    const paisa = toPaisa(transfer.amount);
    raw.push({
      id: transfer.id, kind: "transfer", day: pktDay(transfer.transferDate), time: new Date(transfer.transferDate).getTime(),
      order: Number.MAX_SAFE_INTEGER, tie: transfer.transferNo, credit: incoming ? paisa : 0, debit: outgoing ? paisa : 0, transfer,
    });
  }
  raw.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.order - b.order || (a.tie < b.tie ? -1 : a.tie > b.tie ? 1 : 0)));

  let balance = 0, opening = 0, credits = 0, debits = 0;
  const lines: StatementLine[] = [];
  for (const { time, order: _order, tie: _tie, ...line } of raw) {
    balance += line.credit - line.debit;
    if (period.from && time < period.from.getTime()) { opening = balance; continue; }
    if (!inPeriod(time, period)) continue;
    credits += line.credit;
    debits += line.debit;
    lines.push({ ...line, balance });
  }
  return { opening, credits, debits, net: credits - debits, closing: opening + credits - debits, lines };
}

export type CategoryTotal = { category: string; amount: number; count: number };

export function categoryTotals(lines: StatementLine[], side: "credit" | "debit"): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  for (const line of lines) {
    if (!line.entry || line[side] === 0) continue;
    const category = String(line.entry.category || "Not stated").trim() || "Not stated";
    const row = totals.get(category) || { category, amount: 0, count: 0 };
    row.amount += line[side];
    row.count += 1;
    totals.set(category, row);
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}

export type MonthTotal = { month: string; credits: number; debits: number; closing: number };

/** Every month between first and last is returned, including months with no entry. */
export function monthlyTotals(statement: Statement, firstMonth: string, lastMonth: string): MonthTotal[] {
  const months: MonthTotal[] = [];
  let [year, month] = firstMonth.split("-").map(Number);
  const byMonth = new Map<string, { credits: number; debits: number }>();
  let before = statement.opening;
  for (const line of statement.lines) {
    const key = line.day.slice(0, 7);
    if (key < firstMonth) { before += line.credit - line.debit; continue; }
    const row = byMonth.get(key) || { credits: 0, debits: 0 };
    row.credits += line.credit;
    row.debits += line.debit;
    byMonth.set(key, row);
  }
  let closing = before;
  for (let guard = 0; guard < 1200; guard++) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > lastMonth) break;
    const row = byMonth.get(key) || { credits: 0, debits: 0 };
    closing += row.credits - row.debits;
    months.push({ month: key, ...row, closing });
    if (++month > 12) { month = 1; year += 1; }
  }
  return months;
}

export type AccountTotal = {
  id: string | null; name: string; kind: string; label: string | null; isActive: boolean;
  opening: number; receipts: number; payments: number; transfersIn: number; transfersOut: number; closing: number;
};

/** One line per account, plus a line for money not yet linked to any account. Closings add up to the ledger balance. */
export function accountTotals(
  accounts: Array<{ id: string; name: string; kind: string; accountLabel?: string | null; isActive: boolean }>,
  entries: FinanceEntry[], transfers: FinanceTransfer[], period: Period = {},
): AccountTotal[] {
  const row = (id: string | null, name: string, kind: string, label: string | null, isActive: boolean): AccountTotal => {
    const statement = buildStatement(entries, transfers, id ? { accountIds: [id] } : "unassigned", period);
    const sum = (kindOf: StatementLine["kind"], side: "credit" | "debit") =>
      statement.lines.reduce((total, line) => (line.kind === kindOf ? total + line[side] : total), 0);
    return {
      id, name, kind, label, isActive, opening: statement.opening,
      receipts: sum("entry", "credit"), payments: sum("entry", "debit"),
      transfersIn: sum("transfer", "credit"), transfersOut: sum("transfer", "debit"), closing: statement.closing,
    };
  };
  const rows = accounts.map((a) => row(a.id, a.name, a.kind, a.accountLabel || null, a.isActive));
  const unassigned = row(null, "Not linked to an account", "unassigned", null, true);
  if (unassigned.opening || unassigned.receipts || unassigned.payments) rows.push(unassigned);
  return rows;
}

export type FinanceSubmission = {
  id: string; status: string; amount: unknown; currency: string; financeTransactionId: string | null;
  payerName: string; category: string; [key: string]: any;
};

export type FinanceCheck = {
  key: string; label: string; help: string; count: number; amount: number | null; items: string[]; state: "ok" | "review";
};

/** Read-only checks. They point to records for a person to review and never change anything. */
export function reconciliationChecks(input: {
  accounts: AccountTotal[]; entries: FinanceEntry[]; transfers: FinanceTransfer[]; submissions: FinanceSubmission[];
}): { ledgerBalance: number; accountsTotal: number; difference: number; checks: FinanceCheck[] } {
  const counted = input.entries.filter(isCounted);
  const ledgerBalance = buildStatement(input.entries, []).closing;
  const accountsTotal = input.accounts.reduce((sum, a) => sum + a.closing, 0);
  const byId = new Map(input.entries.map((e) => [e.id, e]));
  const check = (key: string, label: string, help: string, found: Array<{ name: string; paisa: number }>, withAmount = true): FinanceCheck => ({
    key, label, help, count: found.length, amount: withAmount ? found.reduce((s, x) => s + x.paisa, 0) : null,
    items: found.slice(0, 20).map((x) => x.name), state: found.length ? "review" : "ok",
  });
  const entryItem = (e: FinanceEntry) => ({ name: `${e.receiptNo || e.voucherNo || e.transactionNo} · ${e.partyName}`, paisa: toPaisa(e.amount) });
  const approved = input.submissions.filter((s) => s.status === "approved");
  const submissionItem = (s: FinanceSubmission) => ({ name: `${s.payerName} · ${s.category}`, paisa: toPaisa(s.amount) });
  const link = (s: FinanceSubmission) => (s.financeTransactionId ? byId.get(s.financeTransactionId) : undefined);

  const groups = new Map<string, FinanceEntry[]>();
  for (const e of counted) {
    const key = [e.direction, toPaisa(e.amount), pktDay(e.transactionDate), e.partyName.trim().toLowerCase(), e.category.trim().toLowerCase()].join("|");
    groups.set(key, [...(groups.get(key) || []), e]);
  }
  const uses = new Map<string, number>();
  for (const s of approved) if (s.financeTransactionId) uses.set(s.financeTransactionId, (uses.get(s.financeTransactionId) || 0) + 1);

  const checks = [
    check("unassigned", "Entries not linked to an account", "Edit the entry and choose the account that holds or paid the money.", counted.filter((e) => !e.custodianId).map(entryItem)),
    check("missing_ledger", "Approved payments with no ledger entry", "The payment was approved but its receipt is not in the ledger.", approved.filter((s) => !link(s)).map(submissionItem)),
    check("archived_ledger", "Approved payments whose ledger entry is archived", "The payment shows as approved but its receipt no longer counts in the balance.", approved.filter((s) => link(s)?.status === "void").map(submissionItem)),
    check("amount_changed", "Approved amount differs from the ledger amount", "Rupee payments only. Check the correction reason in the audit history.", approved.filter((s) => {
      const entry = link(s);
      return entry && isCounted(entry) && String(s.currency || "PKR").toUpperCase() === "PKR" && toPaisa(entry.amount) !== toPaisa(s.amount);
    }).map(submissionItem)),
    check("shared_ledger", "One ledger entry used by more than one payment", "Each approved payment should have its own receipt.", [...uses].filter(([, n]) => n > 1).map(([id]) => byId.get(id)).filter((e): e is FinanceEntry => Boolean(e)).map(entryItem)),
    check("possible_duplicate", "Possible duplicate entries", "Same day, name, head and amount. This can also be correct, so check the proof.", [...groups.values()].filter((g) => g.length > 1).flatMap((g) => g.slice(1)).map(entryItem)),
    check("missing_number", "Entries without a receipt or voucher number", "Every posted entry should have a permanent number.", counted.filter((e) => !(isDebit(e) ? e.voucherNo : e.receiptNo)).map(entryItem)),
    check("negative_account", "Accounts below zero", "More was paid out than the account received.", input.accounts.filter((a) => a.closing < 0).map((a) => ({ name: a.name, paisa: a.closing }))),
    check("pending_transfer", "Transfers waiting for confirmation", "These do not change any account balance until confirmed.", input.transfers.filter((t) => t.status === "pending").map((t) => ({ name: t.transferNo, paisa: toPaisa(t.amount) }))),
  ];
  return { ledgerBalance, accountsTotal, difference: accountsTotal - ledgerBalance, checks };
}
