import { useState } from "react";
import { C, dayText, Money, monthText, Overview, rupees } from "./shared";

/** Rounds the top of the chart up to a clean number. */
function niceTop(value: number) {
  if (value <= 0) return 1000;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((n) => n * power >= value) || 10) * power;
}
const short = (value: number) => (value >= 1e6 ? `${+(value / 1e6).toFixed(2)}M` : value >= 1000 ? `${+(value / 1000).toFixed(1)}K` : String(value));

function MonthlyChart({ months }: { months: Overview["months"] }) {
  const [active, setActive] = useState(months.length - 1);
  const top = niceTop(Math.max(...months.map((m) => Math.max(m.receipts, m.payments)), 0));
  const month = months[Math.min(active, months.length - 1)];
  return <section className="fin-card" aria-labelledby="fin-months">
    <div className="fin-between"><h3 id="fin-months">Receipts and payments by month</h3>
      <div className="fin-row"><span><i className="fin-key" style={{ backgroundColor: C.positive }} />Receipts (+)</span><span><i className="fin-key fin-hatch" style={{ backgroundColor: C.negative }} />Payments (−)</span></div></div>
    <p role="status" style={{ marginTop: 8 }}><strong>{monthText(month.month, true)}:</strong> receipts {rupees(month.receipts)}, payments {rupees(month.payments)}, balance at month end {rupees(month.closing)}</p>
    <div className="fin-chart">
      <div className="fin-chart-axis" aria-hidden="true">{[4, 3, 2, 1, 0].map((n) => <span key={n}>{short((top * n) / 4)}</span>)}</div>
      {months.map((m, i) => <button type="button" key={m.month} className="fin-chart-month" data-active={i === active} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)}
        aria-label={`${monthText(m.month, true)}: receipts ${rupees(m.receipts)}, payments ${rupees(m.payments)}`}>
        <span className="fin-chart-bars"><i style={{ height: `${(100 * m.receipts) / top}%`, backgroundColor: C.positive }} /><i className="fin-hatch" style={{ height: `${(100 * m.payments) / top}%`, backgroundColor: C.negative }} /></span>
        <span className="fin-chart-label">{monthText(m.month).split(" ")[0]}</span>
      </button>)}
    </div>
    <details style={{ marginTop: 12 }}><summary>Show as a table</summary><div className="fin-scroll" style={{ marginTop: 8 }}><table className="fin-table"><thead><tr><th scope="col">Month</th><th scope="col" className="fin-num">Receipts</th><th scope="col" className="fin-num">Payments</th><th scope="col" className="fin-num">Balance</th></tr></thead>
      <tbody>{months.map((m) => <tr key={m.month}><th scope="row">{monthText(m.month, true)}</th><td className="fin-num"><Money value={m.receipts} /></td><td className="fin-num"><Money value={-m.payments} /></td><td className="fin-num">{rupees(m.closing)}</td></tr>)}</tbody></table></div></details>
  </section>;
}

function Heads({ title, rows, minus }: { title: string; rows: Overview["income"]; minus?: boolean }) {
  const total = rows.reduce((s, r) => s + r.amount, 0), top = rows.slice(0, 6), rest = rows.slice(6);
  const shown = rest.length ? [...top, { category: `Other heads (${rest.length})`, amount: rest.reduce((s, r) => s + r.amount, 0), count: rest.reduce((s, r) => s + r.count, 0) }] : top;
  const max = Math.max(...shown.map((r) => r.amount), 1);
  return <section className="fin-card"><h3>{title}</h3>{!rows.length ? <p className="fin-empty">No entries yet.</p> : <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 13 }}>{shown.map((r) => <li key={r.category}>
    <div className="fin-between"><span>{r.category}</span><span className="fin-num"><strong>{rupees(r.amount)}</strong> <span className="fin-muted">{Math.round((100 * r.amount) / total)}%</span></span></div>
    <div className={`fin-bar${minus ? " fin-hatch" : ""}`} aria-hidden="true" style={{ width: `${Math.max(0.5, (100 * r.amount) / max)}%`, backgroundColor: minus ? C.negative : C.positive }} />
  </li>)}</ul>}</section>;
}

export function FinanceOverviewPanel({ data, onLedger, onAccounts, onReconcile }: { data: Overview; onLedger: () => void; onAccounts: () => void; onReconcile: () => void }) {
  return <div className="fin-stack">
    <MonthlyChart months={data.months} />
    <div className="fin-two"><Heads title="Income by head" rows={data.income} /><Heads title="Expenses by head" rows={data.expenses} minus /></div>
    <div className="fin-two">
      <section className="fin-card"><div className="fin-between"><h3>Recent transactions</h3><button type="button" className="fin-btn" onClick={onLedger}>Open ledger</button></div>
        {!data.recent.length ? <p className="fin-empty">No posted transactions yet.</p> : <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>{data.recent.map((r) => <li key={r.id} className="fin-between" style={{ padding: "11px 0", borderTop: `1px solid ${C.line}`, flexWrap: "nowrap", alignItems: "flex-start" }}>
          <div style={{ minWidth: 0, overflowWrap: "anywhere" }}><strong>{r.party}</strong><div className="fin-muted">{r.category} · {dayText(r.day)}</div></div>
          <div className="fin-num"><Money value={r.credit || -r.debit} /><div className="fin-muted">Balance {rupees(r.balance)}</div></div></li>)}</ul>}
      </section>
      <section className="fin-card"><div className="fin-between"><h3>Balance by account</h3><button type="button" className="fin-btn" onClick={onAccounts}>Open accounts</button></div>
        {!data.accounts.length ? <p className="fin-empty">No accounts added yet.</p> : <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>{data.accounts.map((a) => <li key={a.id || "none"} className="fin-between" style={{ padding: "11px 0", borderTop: `1px solid ${C.line}` }}>
          <span>{a.name}{a.label && <span className="fin-muted"> · {a.label}</span>}</span><strong className={a.balance < 0 ? "fin-minus" : "fin-num"}>{rupees(a.balance)}</strong></li>)}</ul>}
        <p style={{ borderTop: `2px solid ${C.green}`, paddingTop: 10, marginTop: 4 }}>{data.accountsDifference === 0 ? "All accounts together equal the ledger balance." : <>Accounts differ from the ledger by <strong>{rupees(data.accountsDifference)}</strong>. <button type="button" className="fin-btn" onClick={onReconcile}>Open reconciliation</button></>}</p>
      </section>
    </div>
  </div>;
}
