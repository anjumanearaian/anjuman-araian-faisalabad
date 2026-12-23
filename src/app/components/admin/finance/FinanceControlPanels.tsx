import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { apiClient } from "../../../lib/apiClient";
import { AuditEntry, AuditList, C, downloadReport, Money, Notice, plain, ReportFormat, rupees } from "./shared";

type Reconciliation = {
  ledgerBalance: number; accountsTotal: number; difference: number;
  accounts: Array<{ id: string | null; name: string; kind: string; label: string | null; isActive: boolean; balance: number }>;
  checks: Array<{ key: string; label: string; help: string; count: number; amount: number | null; items: string[]; state: "ok" | "review" }>;
};
const paisa = (value: number) => Math.round(value * 100);

export function FinanceReconciliationPanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<Reconciliation | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [actual, setActual] = useState<Record<string, string>>({});
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    apiClient<Reconciliation>("/finance/reconciliation", { signal: controller.signal, cache: "no-store" }).then((d) => { if (!controller.signal.aborted) setData(d); }).catch((e) => { if (!controller.signal.aborted) setError(e?.message || "Reconciliation could not be loaded."); });
    return () => controller.abort();
  }, [refreshKey, retry]);
  if (error) return <Notice kind="error">{error} <button type="button" className="fin-btn" onClick={() => setRetry((n) => n + 1)}>Try again</button></Notice>;
  if (!data) return <p className="fin-card fin-empty" role="status">Checking accounts…</p>;
  const typed = (id: string | null) => { const v = id ? actual[id] : undefined; return v && Number.isFinite(Number(v)) ? Number(v) : null; };
  async function take(format: ReportFormat) {
    setBusy(format); setNote("");
    const statementBalances = Object.fromEntries(data!.accounts.map((a) => [a.id, typed(a.id)]).filter(([, v]) => v !== null));
    try { setNote(`Downloaded ${await downloadReport({ report: "reconciliation", statementBalances }, format)}`); }
    catch (e: any) { setNote(e?.message || "The report could not be made."); }
    finally { setBusy(""); }
  }
  const review = data.checks.filter((c) => c.state === "review").length;
  return <div className="fin-stack">
    <dl className="fin-stats" style={{ margin: 0 }}><div><dt>Ledger balance</dt><dd>{rupees(data.ledgerBalance)}</dd></div><div><dt>Total of all accounts</dt><dd>{rupees(data.accountsTotal)}</dd></div><div><dt>Difference</dt><dd className={data.difference ? "fin-minus" : ""}>{data.difference ? rupees(data.difference) : "None"}</dd></div></dl>
    <section className="fin-card fin-stack"><div><h3>Match with bank and cash</h3><p>Type the balance on the bank statement, or the cash you counted. The difference shows at once. These figures are not saved, so download the report to keep them.</p></div>
      <div className="fin-scroll fin-cards"><table className="fin-table" role="table"><caption className="fin-sr">Account balances and counted balances</caption><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Account</th><th role="columnheader" scope="col" className="fin-num">In the ledger</th><th role="columnheader" scope="col">Bank statement or cash count</th><th role="columnheader" scope="col" className="fin-num">Difference</th></tr></thead>
        <tbody role="rowgroup">{data.accounts.map((a) => { const given = typed(a.id), gap = given === null ? null : (paisa(given) - paisa(a.balance)) / 100; return <tr role="row" key={a.id || "none"}>
          <td role="cell" data-label="Account"><span><strong>{a.name}</strong><small>{a.id ? `${plain(a.kind)}${a.label ? ` · ${a.label}` : ""}${a.isActive ? "" : " · archived"}` : "Link these entries to an account"}</small></span></td><td role="cell" data-label="In the ledger" className="fin-num">{rupees(a.balance)}</td>
          <td role="cell" data-label="Counted">{a.id && <input type="number" step="0.01" inputMode="decimal" style={{ maxWidth: 200 }} aria-label={`Actual balance of ${a.name}`} value={actual[a.id] || ""} onChange={(e) => setActual((old) => ({ ...old, [a.id!]: e.target.value }))} />}</td>
          <td role="cell" data-label="Difference" className="fin-num">{gap === null ? "—" : gap === 0 ? <strong>Matched</strong> : <Money value={gap} />}</td></tr>; })}
          {!data.accounts.length && <tr role="row"><td role="cell" className="fin-empty" colSpan={4}>No accounts added yet.</td></tr>}</tbody></table></div>
      <div className="fin-row">{(["xlsx", "pdf"] as const).map((x) => <button key={x} type="button" className="fin-btn" disabled={Boolean(busy)} onClick={() => void take(x)}><Download size={17} aria-hidden />{busy === x ? "Preparing…" : x === "xlsx" ? "Reconciliation Excel" : "Reconciliation PDF"}</button>)}</div>
      <div aria-live="polite">{note && <Notice kind="info">{note}</Notice>}</div>
    </section>
    <section className="fin-card"><h3>Checks</h3><p style={{ marginBottom: 8 }}>{review ? `${review} of ${data.checks.length} checks need a look.` : `All ${data.checks.length} checks are clear.`} Nothing is changed automatically.</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{data.checks.map((c) => <li key={c.key} style={{ borderTop: `1px solid ${C.line}`, padding: "13px 0", display: "grid", gap: 4 }}>
        <div className="fin-between"><strong>{c.label}</strong><span className="fin-tag" style={{ color: c.state === "ok" ? "#126E4D" : "#8A4B00" }}>{c.state === "ok" ? <CheckCircle2 size={16} aria-hidden /> : <AlertTriangle size={16} aria-hidden />}{c.state === "ok" ? "Clear" : `Review ${c.count}`}</span></div>
        {c.state === "review" && <><p>{c.help}{c.amount !== null && <> Amount: <strong>{rupees(c.amount)}</strong>.</>}</p><details><summary>Show records</summary><ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>{c.items.map((x, i) => <li key={i}>{x}</li>)}{c.count > c.items.length && <li>and {c.count - c.items.length} more in the ledger</li>}</ul></details></>}
      </li>)}</ul></section>
  </div>;
}

export function FinanceAuditPanel({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<{ total: number; page: number; pages: number; rows: AuditEntry[] } | null>(null);
  const [error, setError] = useState("");
  const invalid = Boolean(from && to && from > to);
  useEffect(() => {
    if (invalid) return;
    const controller = new AbortController();
    setError("");
    apiClient<NonNullable<typeof data>>(`/finance/audit-trail?${new URLSearchParams({ page: String(page), from, to })}`, { signal: controller.signal, cache: "no-store" })
      .then((d) => { if (!controller.signal.aborted) setData(d); }).catch((e) => { if (!controller.signal.aborted) setError(e?.message || "The audit trail could not be loaded."); });
    return () => controller.abort();
  }, [page, from, to, refreshKey, invalid]);
  return <div className="fin-stack">
    <section className="fin-card fin-stack"><p>Who changed what, when and why. These records cannot be edited or deleted here.</p>
      <div className="fin-filters" style={{ maxWidth: 420 }}><label className="fin-field">From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label><label className="fin-field">To<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label></div>
      {invalid && <Notice kind="error">Choose an end date on or after the start date.</Notice>}</section>
    {error ? <Notice kind="error">{error}</Notice> : !data ? <p className="fin-card fin-empty" role="status">Loading the audit trail…</p> : !data.rows.length ? <p className="fin-card fin-empty">No finance changes in this period.</p> : <AuditList rows={data.rows} />}
    {data && data.pages > 1 && <nav className="fin-between" aria-label="Audit pages"><span>{data.total} records</span><div className="fin-row"><button type="button" className="fin-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {data.pages}</span><button type="button" className="fin-btn" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button></div></nav>}
  </div>;
}
