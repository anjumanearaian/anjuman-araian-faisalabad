import { randomUUID } from "node:crypto";
import type { Request, Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireFinanceAdmin } from "../middleware/auth";
import {
  accountTotals, buildStatement, categoryTotals, FinanceEntry, FinanceScope, FinanceSubmission, fromPaisa, isCounted,
  monthlyTotals, Period, pktDay, reconciliationChecks, toPaisa,
} from "../lib/financeCalc";
import { buildReport, CSV_REPORTS, REPORT_KEYS } from "../lib/financeReports";
import { reportToCsv, reportToXlsx } from "../lib/financeReportFiles";
import { reportToPdf } from "../lib/financeReportPdf";

type Shared = {
  financeRows: (view: "active" | "archived" | "all") => Promise<any[]>;
  fuzzyMatch: (values: unknown[], query: string) => boolean;
  actor: (req: Request) => Promise<{ id: string | null; name: string; role: string }>;
  reportDay: (value: unknown) => Date | null;
};

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined));
const Filters = z.object({
  from: Day, to: Day,
  account: z.union([z.string().uuid(), z.literal("unassigned"), z.literal("")]).optional().transform((v) => v || undefined),
  direction: z.enum(["all", "credit", "debit"]).optional().default("all"),
  type: z.enum(["all", "revenue", "expense", "adjustment"]).optional().default("all"),
  category: z.string().trim().max(120).optional().default(""),
  q: z.string().trim().max(200).optional().default(""),
});
const LedgerQuery = Filters.extend({
  view: z.enum(["active", "archived", "all"]).optional().default("active"),
  sort: z.enum(["date", "party", "category", "amount"]).optional().default("date"),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  pageSize: z.coerce.number().int().min(10).max(100).optional().default(25),
});
const ReportBody = Filters.extend({
  report: z.enum(REPORT_KEYS),
  format: z.enum(["json", "xlsx", "csv", "pdf"]),
  ids: z.array(z.string().min(1).max(80)).max(5000).optional(),
  statementBalances: z.record(z.string(), z.number().finite().min(-1e10).max(1e10)).optional(),
}).strict();

const bad = (message: string) => Object.assign(new Error(message), { status: 400, statusCode: 400 });
const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
};

/** The reason a person gave for a change, wherever the existing audit rows keep it. */
function auditReason(row: { action: string; afterData: any }): string {
  const after = row.afterData && typeof row.afterData === "object" ? row.afterData : {};
  if (after.correctionReason || after.reason) return String(after.correctionReason || after.reason);
  const label = row.action === "archived_by_super_admin" ? "Archive reason: " : row.action === "restored_by_super_admin" ? "Restore note: " : "";
  const at = label ? String(after.description || "").lastIndexOf(label) : -1;
  return at >= 0 ? String(after.description).slice(at + label.length).trim() : "";
}

// GOV-02/04/09/11/12: read-only finance views and exports. Nothing here changes a financial record;
// an export only adds a line to the finance audit log saying who took which report.
export function registerFinanceReportRoutes(router: Router, { financeRows, fuzzyMatch, actor, reportDay }: Shared) {
  const period = (from?: string, to?: string): Period => {
    const start = from ? reportDay(from) : null, end = to ? reportDay(to) : null;
    if ((from && !start) || (to && !end)) throw bad("Enter a valid date.");
    if (start && end && start > end) throw bad("Choose an end date on or after the start date.");
    return { from: start, until: end ? new Date(end.getTime() + 86400000) : null };
  };
  const matcher = (f: z.infer<typeof Filters>) => {
    if (f.direction === "all" && f.type === "all" && !f.category && !f.q) return undefined;
    return (x: FinanceEntry) =>
      (f.direction === "all" || x.direction === f.direction) && (f.type === "all" || x.type === f.type) &&
      (!f.category || x.category === f.category) &&
      fuzzyMatch([x.partyName, x.paymentSenderName, x.category, x.description, x.receiptNo, x.voucherNo, x.cashBookNo, x.transactionNo,
        x.externalReference, x.member?.memberNo, x.member?.fullName, x.handledByName, x.handledByRole, x.issuedByName], f.q);
  };
  const accounts = () => prisma.financeCustodian.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] });
  const submissions = () => prisma.$queryRaw<FinanceSubmission[]>`
    SELECT id,status,amount::float8 AS amount,currency,"financeTransactionId","payerName","senderName",category,"sourceType","transactionReference","submittedAt"
    FROM "PaymentSubmission" ORDER BY "submittedAt",id`;
  const fail = (error: any, res: any, next: any) => {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: "Check the report filters and try again." });
    if (error?.status === 400) return void res.status(400).json({ error: error.message });
    next(error);
  };

  /** Slips that wait and money that has not come, for each part of the Anjuman. Reads only. */
  const waitingWork = async (pending: FinanceSubmission[]) => {
    const [[files], [shops], people] = await Promise.all([
      prisma.$queryRaw<any[]>`SELECT count(*)::int AS count, COALESCE(sum(m."feeAmount" - COALESCE(x.paid, 0)), 0)::float8 AS rupees FROM "Matrimonial" m LEFT JOIN (
          SELECT s."sourceRecordId", sum(f.amount) AS paid FROM "PaymentSubmission" s JOIN "FinanceTransaction" f ON f.id = s."financeTransactionId"
          WHERE s."sourceType" = 'matrimonial' AND s.status = 'approved' AND f.status = 'posted' AND f.direction = 'credit' GROUP BY s."sourceRecordId") x ON x."sourceRecordId" = m.id
        WHERE m."isActive" = true AND m.status <> 'rejected' AND m."paymentStatus" NOT IN ('received','verified') AND COALESCE(x.paid, 0) < m."feeAmount"
          AND NOT EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType" = 'matrimonial' AND p."sourceRecordId" = m.id AND p.status = 'pending')`,
      prisma.$queryRaw<any[]>`SELECT count(*)::int AS count FROM "Business" b WHERE b.status IN ('pending','approved') AND b."paymentStatus" IN ('pending','submitted','rejected') AND NOT EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType" = 'business' AND p."sourceRecordId" = b.id AND p.status IN ('pending','approved'))`,
      prisma.$queryRaw<any[]>`SELECT (m."membershipType" LIKE 'overseas%') AS overseas, count(*)::int AS count FROM "Member" m WHERE m.status IN ('pending','approved') AND NOT COALESCE(m."isArchived", false) AND m."paymentStatus" IN ('pending','submitted','rejected') AND NOT EXISTS (SELECT 1 FROM "PaymentSubmission" p WHERE p."sourceType" = 'membership' AND p."sourceRecordId" = m.id AND p.status IN ('pending','approved')) GROUP BY 1`,
    ]);
    const usd = (s: FinanceSubmission) => !["", "PKR"].includes(String(s.currency || "").toUpperCase());
    const area = (s: any) => s.sourceType === "matrimonial" || s.sourceType === "business" ? s.sourceType : s.sourceType === "membership" ? (/overseas/i.test(s.category || "") || usd(s) ? "overseas" : "membership") : "other";
    const persons = (overseas: boolean) => ({ count: people.find((p) => p.overseas === overseas)?.count || 0, rupees: 0 });
    const unpaid: Record<string, { count: number; rupees: number } | null> = { matrimonial: { count: files.count, rupees: files.rupees }, business: { count: shops.count, rupees: 0 }, membership: persons(false), overseas: persons(true), other: null };
    return ["matrimonial", "business", "membership", "overseas", "other"].map((key) => { const mine = pending.filter((s) => area(s) === key); return { key, unpaid: unpaid[key], slips: { count: mine.length, rupees: fromPaisa(mine.filter((s) => !usd(s)).reduce((t, s) => t + toPaisa(s.amount), 0)), dollars: mine.filter((s) => String(s.currency).toUpperCase() === "USD").reduce((t, s) => t + Number(s.amount), 0) } }; });
  };

  router.get("/overview", requireFinanceAdmin, async (_req, res, next) => {
    try {
      const [entries, transfers, accountRows, pending] = await Promise.all([financeRows("active"), prisma.financeInternalTransfer.findMany({ where: { status: "confirmed" } }), accounts(), submissions()]);
      const statement = buildStatement(entries, transfers);
      const today = pktDay(new Date()), thisMonth = today.slice(0, 7);
      const [year, month] = thisMonth.split("-").map(Number);
      const start = new Date(Date.UTC(year, month - 12, 1)).toISOString().slice(0, 7);
      const waiting = pending.filter((s) => s.status === "pending");
      const rupee = (s: FinanceSubmission) => String(s.currency || "PKR").toUpperCase() === "PKR";
      const areas = await waitingWork(waiting);
      const heads = (side: "credit" | "debit") => categoryTotals(statement.lines, side).map((c) => ({ ...c, amount: fromPaisa(c.amount) }));
      const byAccount = accountTotals(accountRows, entries, transfers);
      res.set("Cache-Control", "private, no-store").json({
        receipts: fromPaisa(statement.credits), payments: fromPaisa(statement.debits), balance: fromPaisa(statement.closing), count: statement.lines.length,
        pending: { count: waiting.length, rupees: fromPaisa(waiting.filter(rupee).reduce((t, s) => t + toPaisa(s.amount), 0)), otherCurrency: waiting.filter((s) => !rupee(s)).length },
        waiting: areas,
        months: monthlyTotals(statement, start, thisMonth).map((m) => ({ month: m.month, receipts: fromPaisa(m.credits), payments: fromPaisa(m.debits), closing: fromPaisa(m.closing) })),
        income: heads("credit"), expenses: heads("debit"),
        accounts: byAccount.filter((a) => a.isActive || a.closing).map((a) => ({ id: a.id, name: a.name, kind: a.kind, label: a.label, balance: fromPaisa(a.closing) })),
        accountsDifference: fromPaisa(byAccount.reduce((t, a) => t + a.closing, 0) - statement.closing),
        recent: statement.lines.slice(-6).reverse().map((l) => ({ id: l.id, day: l.day, party: l.entry!.partyName, category: l.entry!.category, document: l.entry!.receiptNo || l.entry!.voucherNo || l.entry!.transactionNo, credit: fromPaisa(l.credit), debit: fromPaisa(l.debit), balance: fromPaisa(l.balance) })),
      });
    } catch (error) { fail(error, res, next); }
  });

  // The ledger table: filters, sorting and pages are applied after the running balance is known.
  router.get("/statement", requireFinanceAdmin, async (req, res, next) => {
    try {
      const f = LedgerQuery.parse(req.query), span = period(f.from, f.to);
      const [entries, transfers] = await Promise.all([financeRows(f.view === "active" ? "active" : "all"), f.account && f.account !== "unassigned" ? prisma.financeInternalTransfer.findMany({ where: { status: "confirmed" } }) : Promise.resolve([])]);
      const scope: FinanceScope = !f.account ? "all" : f.account === "unassigned" ? "unassigned" : { accountIds: [f.account] };
      const statement = buildStatement(entries, transfers, scope, span), match = matcher(f);
      const names = new Map((transfers.length ? await accounts() : []).map((a) => [a.id, a.name]));
      type Row = { row: any; day: string; amount: number; credit: number; debit: number; balance: number | null };
      let rows: Row[] = [];
      if (f.view !== "archived") rows = statement.lines.filter((l) => (l.entry ? !match || match(l.entry) : !match)).map((l) => ({
        day: l.day, amount: l.credit + l.debit, credit: l.credit, debit: l.debit, balance: l.balance,
        row: l.entry || {
          id: `transfer:${l.id}`, source: "transfer", serialNo: null, transactionNo: l.transfer!.transferNo, type: "transfer", direction: l.credit ? "credit" : "debit",
          partyName: `${names.get(l.transfer!.fromCustodianId) || "Account"} to ${names.get(l.transfer!.toCustodianId) || "Account"}`, category: "Internal transfer",
          amount: l.transfer!.amount, status: "confirmed", transactionDate: l.transfer!.transferDate, paymentMethod: l.transfer!.paymentMethod,
          externalReference: l.transfer!.externalReference, description: l.transfer!.remarks, proofUrl: l.transfer!.proofUrl,
        },
      }));
      if (f.view !== "active") {
        // Archived and legacy rows are shown for reference with no balance; they never enter a total.
        const outside = entries.filter((e: any) => !isCounted(e) && (f.view === "all" || e.status === "void")).filter((e: any) => {
          const time = new Date(e.transactionDate).getTime();
          return (!span.from || time >= span.from.getTime()) && (!span.until || time < span.until.getTime()) &&
            (!f.account || (f.account === "unassigned" ? !e.custodianId : e.custodianId === f.account)) && (!match || match(e));
        });
        rows.push(...outside.map((e: any) => ({ row: e, day: pktDay(e.transactionDate), amount: toPaisa(e.amount), credit: 0, debit: 0, balance: null })));
        if (f.view === "all") rows = rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.day < b.r.day ? -1 : a.r.day > b.r.day ? 1 : a.i - b.i)).map((x) => x.r);
        else rows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.row.serialNo ?? 0) - (b.row.serialNo ?? 0)));
      }
      const shown = { receipts: 0, payments: 0 };
      for (const r of rows) { shown.receipts += r.credit; shown.payments += r.debit; }
      if (f.sort === "amount") rows.sort((a, b) => a.amount - b.amount);
      if (f.sort === "party" || f.sort === "category") { const key = f.sort === "party" ? "partyName" : "category"; rows.sort((a, b) => String(a.row[key]).localeCompare(String(b.row[key]))); }
      if (f.order === "desc") rows.reverse();
      const pages = Math.max(1, Math.ceil(rows.length / f.pageSize)), page = Math.min(f.page, pages);
      res.set("Cache-Control", "private, no-store").json({
        opening: fromPaisa(statement.opening), receipts: fromPaisa(statement.credits), payments: fromPaisa(statement.debits), closing: fromPaisa(statement.closing),
        filtered: Boolean(match), listReceipts: fromPaisa(shown.receipts), listPayments: fromPaisa(shown.payments),
        categories: [...new Set(entries.map((e: any) => String(e.category)))].sort((a, b) => a.localeCompare(b)),
        total: rows.length, page, pages, pageSize: f.pageSize,
        rows: rows.slice((page - 1) * f.pageSize, page * f.pageSize).map((r) => ({ ...r.row, day: r.day, balance: r.balance == null ? null : fromPaisa(r.balance) })),
      });
    } catch (error) { fail(error, res, next); }
  });

  router.get("/reconciliation", requireFinanceAdmin, async (_req, res, next) => {
    try {
      const [entries, transfers, accountRows, payments] = await Promise.all([financeRows("all"), prisma.financeInternalTransfer.findMany(), accounts(), submissions()]);
      const totals = accountTotals(accountRows, entries, transfers);
      const result = reconciliationChecks({ accounts: totals, entries, transfers, submissions: payments });
      res.set("Cache-Control", "private, no-store").json({
        ledgerBalance: fromPaisa(result.ledgerBalance), accountsTotal: fromPaisa(result.accountsTotal), difference: fromPaisa(result.difference),
        accounts: totals.map((a) => ({ id: a.id, name: a.name, kind: a.kind, label: a.label, isActive: a.isActive, balance: fromPaisa(a.closing) })),
        checks: result.checks.map((c) => ({ ...c, amount: c.amount == null ? null : fromPaisa(c.amount) })),
      });
    } catch (error) { fail(error, res, next); }
  });

  const auditInclude = { transaction: { select: { transactionNo: true, receiptNo: true, voucherNo: true, partyName: true } } } as const;
  const auditReference = (a: any) => a.transaction
    ? `${a.transaction.receiptNo || a.transaction.voucherNo || a.transaction.transactionNo} · ${a.transaction.partyName}`
    : String(a.afterData?.transferNo || a.afterData?.reference || a.afterData?.name || "");
  router.get("/audit-trail", requireFinanceAdmin, async (req, res, next) => {
    try {
      const f = z.object({ page: z.coerce.number().int().min(1).max(100000).optional().default(1), from: Day, to: Day }).parse(req.query), span = period(f.from, f.to);
      const where = { createdAt: { gte: span.from ?? undefined, lt: span.until ?? undefined } };
      const [total, rows] = await Promise.all([
        prisma.financeAuditLog.count({ where }),
        prisma.financeAuditLog.findMany({ where, include: auditInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (f.page - 1) * 25, take: 25 }),
      ]);
      res.set("Cache-Control", "private, no-store").json({
        total, page: f.page, pages: Math.max(1, Math.ceil(total / 25)),
        rows: rows.map((a) => ({ id: a.id, action: a.action, actorName: a.actorName, createdAt: a.createdAt, beforeData: a.beforeData, afterData: a.afterData, reference: auditReference(a), reason: auditReason(a) })),
      });
    } catch (error) { fail(error, res, next); }
  });

  // POST so that search words and selected records never appear in a web address or server log.
  router.post("/report", requireFinanceAdmin, async (req, res, next) => {
    try {
      const body = ReportBody.parse(req.body), span = period(body.from, body.to);
      if (body.report === "selected" && !body.ids?.length) throw bad("Select at least one transaction.");
      if ((body.report === "monthly" || body.report === "annual") && !(span.from && span.until)) throw bad("Choose the month or year for this report.");
      if (body.format === "csv" && !CSV_REPORTS.includes(body.report)) throw bad("CSV is available for the General Ledger and selected transactions. Use Excel or PDF for this report.");
      const who = await actor(req), now = new Date();
      const [entries, transfers, accountRows, payments, audit] = await Promise.all([
        financeRows("all"), prisma.financeInternalTransfer.findMany({ orderBy: [{ transferDate: "asc" }, { createdAt: "asc" }] }), accounts(),
        ["pending", "reconciliation"].includes(body.report) ? submissions() : Promise.resolve([] as FinanceSubmission[]),
        body.report === "reconciliation"
          ? prisma.financeAuditLog.findMany({ where: { createdAt: { gte: span.from ?? undefined, lt: span.until ?? undefined } }, include: auditInclude, orderBy: { createdAt: "desc" }, take: 1000 })
          : Promise.resolve([] as any[]),
      ]);
      const filterText = [body.direction === "credit" ? "credit only" : body.direction === "debit" ? "debit only" : "", body.type !== "all" ? `type: ${body.type}` : "", body.category && `head: ${body.category}`, body.q && `search: ${body.q}`].filter(Boolean).join(", ");
      const report = buildReport({
        entries, transfers, submissions: payments, accounts: accountRows,
        audit: audit.map((a) => ({ createdAt: a.createdAt, action: a.action, actorName: a.actorName, reason: auditReason(a), reference: auditReference(a) })),
      }, {
        report: body.report, period: span, accountId: body.account, match: matcher(body), filterText, ids: body.ids, statementBalances: body.statementBalances,
        reference: body.format === "json" ? "Preview" : `AEA-FIN-${pktDay(now).replace(/-/g, "")}-${randomUUID().slice(0, 6).toUpperCase()}`,
        generatedAt: now, generatedBy: who.name,
      });
      if (audit.length === 1000) report.notes.push("Only the latest 1,000 finance changes are listed. Choose a shorter period to see the rest.");
      if (body.format === "csv" && report.sections.length > 1) throw bad("The selection mixes counted and archived records. Use Excel or PDF, or select only one kind.");
      res.set("Cache-Control", "private, no-store");
      if (body.format === "json") return void res.json(report);
      const file = body.format === "xlsx" ? reportToXlsx(report) : body.format === "csv" ? reportToCsv(report) : reportToPdf(report);
      // Recorded before the file leaves the server. If this fails, no file is given out.
      await prisma.financeAuditLog.create({ data: { action: "report_exported", actorAdminId: who.id, actorName: who.name, afterData: {
        reference: report.reference, report: report.title, format: body.format, period: report.period, accounts: report.scope, filters: filterText || null, rows: report.rowCount,
      } } });
      res.setHeader("Content-Type", MIME[body.format]);
      res.setHeader("Content-Disposition", `attachment; filename="${body.report}-${report.reference}.${body.format}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(file);
    } catch (error) { fail(error, res, next); }
  });
}
