import { useState } from "react";
import { Download } from "lucide-react";
import { dayText, downloadReport, Money, monthText, Notice, previewReport, ReportFormat, ReportModel, rupees, todayPkt } from "./shared";

const REPORTS = [
  { id: "general-ledger", name: "Complete general ledger", about: "Every verified transaction with its running balance", account: true, csv: true },
  { id: "income", name: "Income statement", about: "Receipts by head", account: true },
  { id: "expense", name: "Expense statement", about: "Payments by head", account: true },
  { id: "membership", name: "Membership fees", about: "Annual, life and Executive Committee money" },
  { id: "cash-book", name: "Cash book", about: "Cash accounts only, with transfers" },
  { id: "bank", name: "Bank account statement", about: "One bank account, or all of them", account: true },
  { id: "accounts", name: "Account-wise report", about: "Opening, movement and closing of each account" },
  { id: "transfers", name: "Internal transfers", about: "Money moved between own accounts" },
  { id: "monthly", name: "Monthly report", about: "One month in full", period: "month" },
  { id: "annual", name: "Annual report", about: "One year, month by month", period: "year" },
  { id: "pending", name: "Pending verification", about: "Payments not yet approved", period: "none" },
  { id: "reconciliation", name: "Audit and reconciliation", about: "Checks, account match and list of changes" },
] as Array<{ id: string; name: string; about: string; account?: boolean; csv?: boolean; period?: "month" | "year" | "none" }>;

function lastDay(month: string) { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); }

function Preview({ report }: { report: ReportModel }) {
  return <section className="fin-card fin-stack" aria-label="Report preview">
    <div><h3>{report.title}</h3><p>{report.period} · {report.scope}</p></div>
    <dl className="fin-stats" style={{ margin: 0 }}>{report.summary.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{rupees(s.paisa / 100)}</dd></div>)}</dl>
    {report.sections.map((section) => {
      const shown = section.columns.map((column, i) => ({ column, i })).filter((x) => !x.column.detail);
      const cell = (value: string | number | null, column: (typeof shown)[number]["column"]) => value === null ? "" : column.type === "money" ? (/\([+-]\)|^Difference$/.test(column.label) ? <Money value={Number(value) / 100} empty="0" /> : rupees(Number(value) / 100)) : column.type === "date" ? dayText(String(value)) : column.key === "month" && value !== "Total" ? monthText(String(value), true) : value;
      const cls = (type: string) => (type === "money" || type === "count" ? "fin-num" : undefined);
      return <div key={section.title}><h3 style={{ marginBottom: 8 }}>{section.title}</h3><div className="fin-scroll" tabIndex={0} role="region" aria-label={section.title}><table className="fin-table"><thead><tr>{shown.map(({ column }) => <th scope="col" key={column.key} className={cls(column.type)}>{column.label.replace("(-)", "(−)")}</th>)}</tr></thead>
        <tbody>{section.rows.slice(0, 100).map((row, r) => <tr key={r}>{shown.map(({ column, i }) => <td key={column.key} className={cls(column.type)}>{cell(row[i], column)}</td>)}</tr>)}{!section.rows.length && <tr><td className="fin-empty" colSpan={shown.length}>No records in this period.</td></tr>}</tbody>
        {section.totals && section.rows.length > 0 && <tfoot><tr>{shown.map(({ column, i }) => <td key={column.key} className={cls(column.type)}>{cell(section.totals![i], column)}</td>)}</tr></tfoot>}</table></div>
        {section.rows.length > 100 && <p style={{ marginTop: 6 }}>First 100 of {section.rows.length} rows shown. The download has all of them, and the total is for all of them.</p>}</div>;
    })}
    {report.notes.map((note) => <p key={note}>{note}</p>)}
  </section>;
}

export function FinanceReportsPanel({ accounts }: { accounts: Array<{ id: string; name: string; kind: string; isActive: boolean }> }) {
  const today = todayPkt();
  const [id, setId] = useState("general-ledger");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [account, setAccount] = useState("");
  const [preview, setPreview] = useState<ReportModel | null>(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const report = REPORTS.find((r) => r.id === id)!;
  const reset = () => { setPreview(null); setMessage(null); };
  const invalid = !report.period && Boolean(from && to && from > to) || (report.period === "month" && !/^\d{4}-\d{2}$/.test(month));
  const body = () => ({
    report: id, account: report.account ? account : "",
    ...(report.period === "month" ? { from: `${month}-01`, to: lastDay(month) } : report.period === "year" ? { from: `${year}-01-01`, to: `${year}-12-31` } : report.period === "none" ? {} : { from, to }),
  });
  async function run(what: "preview" | ReportFormat) {
    setBusy(what); setMessage(null);
    try {
      if (what === "preview") setPreview(await previewReport(body()));
      else setMessage({ kind: "info", text: `Downloaded ${await downloadReport(body(), what)}` });
    } catch (e: any) { setMessage({ kind: "error", text: e?.message || "The report could not be made." }); }
    finally { setBusy(""); }
  }
  const quick = (label: string, a: string, b: string) => <button type="button" className="fin-btn" aria-pressed={from === a && to === b} onClick={() => { setFrom(a); setTo(b); reset(); }}>{label}</button>;
  const y = Number(today.slice(0, 4)), thisMonth = today.slice(0, 7), previous = new Date(Date.UTC(y, Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
  return <div className="fin-stack">
    <section className="fin-card fin-stack">
      <div className="fin-filters">
        <label className="fin-field fin-wide fin-search">Report<select value={id} onChange={(e) => { setId(e.target.value); setAccount(""); reset(); }}>{REPORTS.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        {report.period === "month" && <label className="fin-field">Month<input type="month" value={month} max={thisMonth} onChange={(e) => { setMonth(e.target.value); reset(); }} /></label>}
        {report.period === "year" && <label className="fin-field">Year<select value={year} onChange={(e) => { setYear(e.target.value); reset(); }}>{Array.from({ length: Math.max(6, y - 2019) }, (_, i) => String(y - i)).map((n) => <option key={n}>{n}</option>)}</select></label>}
        {!report.period && <><label className="fin-field">From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} /></label><label className="fin-field">To<input type="date" value={to} onChange={(e) => { setTo(e.target.value); reset(); }} /></label></>}
        {report.account && <label className="fin-field">Account<select value={account} onChange={(e) => { setAccount(e.target.value); reset(); }}><option value="">{id === "bank" ? "All bank accounts" : "All accounts"}</option>{accounts.filter((a) => id !== "bank" || a.kind === "organization_account").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      </div>
      <p>{report.about}.</p>
      {!report.period && <div className="fin-row">{quick("All dates", "", "")}{quick("This month", `${thisMonth}-01`, today)}{quick("Last month", `${previous}-01`, lastDay(previous))}{quick("This year", `${y}-01-01`, today)}{quick("Last year", `${y - 1}-01-01`, `${y - 1}-12-31`)}</div>}
      {invalid && <Notice kind="error">Check the dates. The end date must be on or after the start date.</Notice>}
      <div className="fin-row"><button type="button" className="fin-btn fin-main" disabled={Boolean(busy) || invalid} onClick={() => void run("preview")}>{busy === "preview" ? "Preparing…" : "Show report"}</button>
        {(["xlsx", "csv", "pdf"] as const).filter((x) => x !== "csv" || report.csv).map((x) => <button key={x} type="button" className="fin-btn" disabled={Boolean(busy) || invalid} onClick={() => void run(x)}><Download size={17} aria-hidden />{busy === x ? "Preparing…" : x === "xlsx" ? "Excel" : x.toUpperCase()}</button>)}</div>
      <div aria-live="polite">{message && <Notice kind={message.kind}>{message.text}</Notice>}</div>
    </section>
    {preview && <Preview report={preview} />}
  </div>;
}
