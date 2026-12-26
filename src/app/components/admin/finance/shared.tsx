import type { ReactNode } from "react";
import { apiClient } from "../../../lib/apiClient";

// GOV-04/09: finance colours. A plus or minus sign and a word always go with the colour.
export const C = { green: "#103E30", positive: "#16835C", negative: "#B42318", bg: "#F7F8F5", text: "#172B24", muted: "#44574E", line: "#D9DFD9", gold: "#C8A04A" };

export type LedgerRow = {
  id: string; source: "ledger" | "legacy" | "transfer"; serialNo?: number | null; transactionNo: string; type: string; direction: "credit" | "debit";
  partyName: string; paymentSenderName?: string | null; member?: { id: string; memberNo: string; fullName: string } | null; memberId?: string | null;
  category: string; amount: number; status: string; transactionDate: string; day: string; balance: number | null;
  receiptNo?: string | null; voucherNo?: string | null; cashBookNo?: string | null; paymentMethod?: string | null; externalReference?: string | null;
  description?: string | null; proofUrl?: string | null; supportingDocuments?: string[]; custodian?: { id: string; name: string; accountLabel?: string | null } | null;
  handledByName?: string | null; handledByRole?: string | null; issuedByName?: string | null; issuedByRole?: string | null;
};
export type LedgerPage = {
  opening: number; receipts: number; payments: number; closing: number; filtered: boolean; listReceipts: number; listPayments: number;
  categories: string[]; total: number; page: number; pages: number; pageSize: number; rows: LedgerRow[];
};
export type Overview = {
  receipts: number; payments: number; balance: number; count: number;
  pending: { count: number; rupees: number; otherCurrency: number };
  waiting: Array<{ key: "matrimonial" | "business" | "membership" | "overseas" | "other"; slips: { count: number; rupees: number; dollars: number }; /** People or files without the full payment; null where this cannot be known. */ unpaid: { count: number; rupees: number } | null }>;
  months: Array<{ month: string; receipts: number; payments: number; closing: number }>;
  income: Array<{ category: string; amount: number; count: number }>; expenses: Array<{ category: string; amount: number; count: number }>;
  accounts: Array<{ id: string | null; name: string; kind: string; label: string | null; balance: number }>; accountsDifference: number;
  recent: Array<{ id: string; day: string; party: string; category: string; document: string; credit: number; debit: number; balance: number }>;
};
export type ReportModel = {
  key: string; title: string; reference: string; period: string; scope: string; rowCount: number; notes: string[];
  summary: Array<{ label: string; paisa: number }>;
  sections: Array<{ title: string; columns: Array<{ key: string; label: string; type: "text" | "date" | "money" | "count"; detail?: boolean }>; rows: Array<Array<string | number | null>>; totals?: Array<string | number | null> }>;
};
export type ReportFormat = "xlsx" | "csv" | "pdf";
export type AuditEntry = { id: string; action: string; actorName?: string | null; createdAt: string; beforeData?: Record<string, unknown> | null; afterData?: Record<string, unknown> | null; reference?: string; reason?: string };

const number = (value: number) => Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
/** Rs. 1,000 or −Rs. 1,000 */
export const rupees = (value: number) => `${value < 0 ? "−" : ""}Rs. ${number(value)}`;
/** +1,000 or −1,000 */
export const signed = (value: number) => `${value < 0 ? "−" : value > 0 ? "+" : ""}${number(value)}`;
export const dayText = (day: string) => day.slice(0, 10).split("-").reverse().join("/");
export const monthText = (month: string, long = false) => new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" });
export const todayPkt = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
export const plain = (value: unknown) => { const t = String(value ?? "").replace(/_/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };

export function Money({ value, empty = "—" }: { value: number; empty?: string }) {
  if (!value) return <span className="fin-muted">{empty}</span>;
  return <span className={value < 0 ? "fin-minus" : "fin-plus"}>{signed(value)}</span>;
}

export const previewReport = (body: Record<string, unknown>) => apiClient<ReportModel>("/finance/report", { method: "POST", body: JSON.stringify({ ...body, format: "json" }) });

/** Downloads a report made on the server from the same figures the page shows. */
export async function downloadReport(body: Record<string, unknown>, format: ReportFormat) {
  const response = await fetch("/api/__proxy__finance__report", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("araian_admin_token") || ""}` },
    body: JSON.stringify({ ...body, format }),
  });
  if (response.status === 401) window.dispatchEvent(new Event("araian-admin-session-expired"));
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "The report could not be made. Please try again.");
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") || "")?.[1] || `finance-report.${format}`;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return name;
}

const HIDDEN = new Set(["id", "updatedAt", "createdAt", "reason", "correctionReason", "serialNo", "issuedByAdminId", "initiatedByAdminId", "confirmedByAdminId"]);
/** Old and new value of every field that changed. */
export function auditChanges(entry: AuditEntry) {
  const before = entry.beforeData, after = entry.afterData;
  if (!before || !after) return [];
  const show = (v: unknown) => (v == null || v === "" ? "empty" : String(v));
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => !HIDDEN.has(k) && k in after && [before[k], after[k]].every((v) => v == null || typeof v !== "object") && show(before[k]) !== show(after[k]))
    .map((k) => ({ field: plain(k.replace(/([A-Z])/g, " $1").toLowerCase()), before: show(before[k]), after: show(after[k]) }));
}
export function AuditList({ rows }: { rows: AuditEntry[] }) {
  return <ul className="fin-audit">{rows.map((row) => {
    const changes = auditChanges(row), data = row.afterData || {};
    return <li key={row.id}>
      <div className="fin-between"><strong>{plain(row.action)}</strong><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })}</time></div>
      {row.reference && <div>{row.reference}</div>}
      <div className="fin-muted">By {row.actorName || "System"}</div>
      {row.reason && <div><b>Reason:</b> {row.reason}</div>}
      {row.action === "report_exported" && <div>{plain(data.report)} · {String(data.format || "").toUpperCase()} · {String(data.period || "")}</div>}
      {changes.length > 0 && <table className="fin-changes"><caption className="fin-sr">Changed values</caption><thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
        <tbody>{changes.map((c) => <tr key={c.field}><th scope="row">{c.field}</th><td>{c.before}</td><td>{c.after}</td></tr>)}</tbody></table>}
    </li>;
  })}</ul>;
}

/** The row button a menu was opened from, so focus goes back to it when a window opened from that menu closes. */
export const lastMenuButton: { current: HTMLElement | null } = { current: null };
export const returnFocus = (event: Event) => { event.preventDefault(); lastMenuButton.current?.focus(); };

export function Notice({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  return <div className={`fin-notice fin-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

export const FINANCE_CSS = `
.fin .fin-tabs{display:flex;flex-wrap:wrap;gap:4px;border-bottom:1px solid ${C.line}}
.fin .fin-tabs button{min-height:48px;padding:0 16px;border:0;border-bottom:4px solid transparent;background:none;font:inherit;font-size:16px;font-weight:700;color:#46554c;cursor:pointer}
.fin .fin-tabs button[aria-current]{color:${C.green};border-color:#c8a04a}
.fin .fin-tabs button:focus-visible{outline:3px solid #c8a04a;outline-offset:-3px}
.fin{color:${C.text};font-size:15px;line-height:1.5}
.fin *{box-sizing:border-box}
.fin h3{margin:0;font-weight:700;color:${C.green};font-size:18px;line-height:1.3}
.fin p{margin:0}
.fin .fin-card{background:#fff;border:1px solid ${C.line};border-radius:12px;padding:20px;min-width:0}
.fin.fin-stack,.fin .fin-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}
.fin .fin-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.fin .fin-between,.fin .fin-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.fin .fin-between{justify-content:space-between}
.fin-muted{color:${C.muted}}
.fin-plus{color:${C.positive};font-weight:700}.fin-minus{color:${C.negative};font-weight:700}
.fin-plus,.fin-minus,.fin .fin-num{font-variant-numeric:tabular-nums;white-space:nowrap}
.fin .fin-num{text-align:right}
.fin-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.fin label.fin-field{display:grid;gap:5px;font-weight:700;font-size:14px;color:${C.text};min-width:0}
.fin input:not([type=checkbox]),.fin select{min-height:44px;width:100%;border:1px solid #7E8E85;border-radius:8px;padding:8px 11px;font:inherit;font-weight:400;font-size:15px;color:${C.text};background:#fff}
.fin input[type=checkbox]{width:20px;height:20px;accent-color:${C.green};margin:0}
.fin-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:9px 15px;border-radius:8px;border:1px solid ${C.green};background:#fff;color:${C.green};font:inherit;font-size:15px;font-weight:700;cursor:pointer;text-decoration:none}
.fin-btn:hover:not(:disabled){background:#EAF1EC}.fin-btn.fin-main{background:${C.green};color:#fff}.fin-btn.fin-main:hover:not(:disabled){background:#0B2E23}
.fin-btn:disabled{opacity:.55;cursor:not-allowed}
.fin :focus-visible,.fin-btn:focus-visible,.fin-menu :focus-visible,.fin-dialog :focus-visible{outline:3px solid #1D6FB8;outline-offset:2px}
.fin .fin-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-items:end}
.fin .fin-filters .fin-wide{grid-column:span 2}
.fin .fin-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:1px;background:${C.line};border:1px solid ${C.line};border-radius:10px;overflow:hidden}
.fin .fin-stats>div{background:#fff;padding:12px 16px}.fin .fin-stats dt{font-size:14px;color:${C.muted}}.fin .fin-stats dd{margin:2px 0 0;font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}
.fin .fin-scroll{overflow:auto;max-height:72vh;border:1px solid ${C.line};border-radius:10px;background:#fff}
.fin table.fin-table{width:100%;border-collapse:separate;border-spacing:0;font-size:15px}
.fin .fin-table th,.fin .fin-table td{padding:10px 12px;text-align:left;vertical-align:top;border-bottom:1px solid ${C.line}}
.fin .fin-table thead th{position:sticky;top:0;z-index:2;background:#E8EFEA;color:${C.text};font-size:14px;white-space:nowrap;vertical-align:middle}
.fin [aria-live]:empty{position:absolute}
.fin .fin-table th.fin-num,.fin .fin-table td.fin-num{text-align:right}
.fin .fin-table tbody th{font-weight:700}
.fin .fin-table tfoot td,.fin .fin-table tfoot th{border-top:2px solid ${C.green};border-bottom:0;font-weight:700}
.fin .fin-table small{display:block;font-size:14px;color:${C.muted};font-weight:400}
.fin .fin-table tr[data-selected=true] td:first-child{box-shadow:inset 4px 0 0 ${C.green}}
.fin .fin-sort{border:0;background:none;font:inherit;color:inherit;cursor:pointer;padding:0;display:inline-flex;gap:5px;align-items:center;min-height:28px}
.fin-tag{display:inline-flex;gap:5px;align-items:center;border:1px solid currentColor;border-radius:6px;padding:1px 8px;font-size:14px;font-weight:700;white-space:nowrap}
.fin-notice{padding:12px 15px;border-radius:8px;font-weight:600}.fin-error{background:#FDECEA;color:#8A1C12}.fin-info{background:#E8EFEA;color:${C.text}}
.fin .fin-empty{padding:34px 16px;text-align:center;color:${C.muted}}
.fin-audit{list-style:none;margin:0;padding:0;display:grid;gap:10px}.fin-audit li{border:1px solid ${C.line};border-radius:10px;padding:12px 15px;display:grid;gap:4px;overflow-wrap:anywhere;background:#fff}
.fin-changes{border-collapse:collapse;margin-top:6px;font-size:14px;width:100%}.fin-changes th,.fin-changes td{text-align:left;padding:5px 9px;border:1px solid ${C.line};vertical-align:top}
.fin-menu{background:#fff;border:1px solid ${C.line};border-radius:10px;box-shadow:0 10px 30px rgba(16,62,48,.2);padding:6px;min-width:210px;z-index:1200;color:${C.text};font-family:Lato,Arial,sans-serif}
.fin-menu [role^=menuitem]{display:flex;gap:10px;align-items:center;min-height:42px;padding:8px 12px;border-radius:7px;font-size:15px;cursor:pointer;outline:none}
.fin-menu [data-highlighted]{background:#E8EFEA}.fin-menu .fin-danger{color:${C.negative}}
.fin-overlay{position:fixed;inset:0;background:rgba(10,30,22,.55);z-index:1000}
.fin-dialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,94vw);max-height:88vh;overflow:auto;background:#fff;border-radius:14px;padding:22px;z-index:1001;color:${C.text};font-family:Lato,Arial,sans-serif;font-size:15px;line-height:1.5}
.fin-dialog dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 20px;margin:16px 0}.fin-dialog dt{color:${C.muted};font-size:14px}.fin-dialog dd{margin:0;font-weight:700;overflow-wrap:anywhere}
.fin-chart{display:flex;align-items:stretch;gap:4px;height:230px;margin-top:14px}
.fin-chart-axis{display:flex;flex-direction:column;justify-content:space-between;font-size:13px;color:${C.muted};text-align:right;padding-bottom:28px;white-space:nowrap}
.fin-chart-month{flex:1;min-width:0;display:flex;flex-direction:column;border:0;background:none;padding:0;font:inherit;color:inherit;border-radius:6px;cursor:default}
.fin-chart-month:hover,.fin-chart-month[data-active=true]{background:#EEF3EF}
.fin-chart-bars{flex:1;display:flex;align-items:flex-end;justify-content:center;gap:2px;border-bottom:1px solid #8A9990}
.fin-chart-bars i{display:block;width:min(16px,42%);border-radius:4px 4px 0 0}
.fin-hatch{background-image:repeating-linear-gradient(135deg,transparent 0 4px,rgba(255,255,255,.55) 4px 6px)}
.fin-chart-label{height:28px;font-size:13px;line-height:28px;color:${C.muted};text-align:center;white-space:nowrap}
.fin-key{display:inline-block;width:14px;height:14px;border-radius:3px;margin-right:7px;vertical-align:-2px}
.fin-bar{height:10px;border-radius:0 4px 4px 0;margin-top:5px}
.fin details summary{cursor:pointer;font-weight:700;color:${C.green};min-height:32px}
@media(max-width:1000px){.fin .fin-two{grid-template-columns:1fr}}
@media(max-width:760px){
 .fin .fin-card{padding:15px}.fin .fin-filters .fin-wide{grid-column:auto}.fin .fin-filters{grid-template-columns:1fr 1fr}.fin .fin-filters .fin-search{grid-column:1/-1}
 .fin .fin-scroll.fin-cards{max-height:none;border:0;background:none;overflow:visible}
 .fin .fin-cards table,.fin .fin-cards tbody,.fin .fin-cards tr,.fin .fin-cards td{display:block;width:100%}
 .fin .fin-cards thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 .fin .fin-cards tr{border:1px solid ${C.line};border-radius:10px;background:#fff;margin-bottom:10px;padding:8px 13px}
 .fin .fin-cards td,.fin .fin-cards td.fin-num{display:flex;justify-content:space-between;gap:16px;text-align:right;border:0;padding:6px 0}
 .fin .fin-cards td::before{content:attr(data-label);color:${C.muted};text-align:left;flex:none}
 .fin .fin-cards td.fin-empty{display:block;text-align:center}
 .fin-dialog dl{grid-template-columns:1fr}
 .fin-chart-month:nth-child(odd) .fin-chart-label{visibility:hidden}
}
@media(prefers-reduced-motion:reduce){.fin *{transition:none!important}}
`;
