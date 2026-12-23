import { useEffect, useMemo, useRef, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import { Archive, ArrowDown, ArrowUp, Columns3, Download, Edit2, Eye, FileText, History, MoreVertical, RotateCcw, X } from "lucide-react";
import { apiClient } from "../../../lib/apiClient";
import { openDocument } from "../../../lib/openDocument";
import { dayText, downloadReport, LedgerPage, LedgerRow, lastMenuButton, Money, Notice, plain, ReportFormat, returnFocus, rupees } from "./shared";

type Props = {
  direction: "all" | "credit" | "debit"; isSuperAdmin: boolean; refreshKey: number;
  accounts: Array<{ id: string; name: string; isActive: boolean }>;
  onEdit: (row: LedgerRow) => void; onArchive: (row: LedgerRow) => void; onRestore: (row: LedgerRow) => void; onPdf: (row: LedgerRow) => void; onAudit: (row: LedgerRow) => void;
};
const COLUMNS = [["reference", "Transaction No."], ["head", "Head"], ["document", "Receipt / Voucher"], ["method", "Payment method"], ["account", "Account"], ["status", "Status"]] as const;
type Column = (typeof COLUMNS)[number][0];
const DEFAULT: Column[] = ["head", "document", "account"];
const KEY = "aea-finance-ledger-columns";
function savedColumns(): Column[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || ""); if (Array.isArray(v)) return COLUMNS.map((c) => c[0]).filter((c) => v.includes(c)); } catch { /* first visit or storage blocked */ }
  return DEFAULT;
}
const statusText = (row: LedgerRow) => (row.source === "legacy" ? "Old reference" : row.status === "void" ? "Archived" : row.source === "transfer" ? "Confirmed" : "Verified");
const blank = { q: "", from: "", to: "", account: "", type: "all", category: "", view: "active" };

export function FinanceLedgerPanel({ direction, isSuperAdmin, refreshKey, accounts, onEdit, onArchive, onRestore, onPdf, onAudit }: Props) {
  const [f, setF] = useState(blank);
  const [side, setSide] = useState(direction);
  const [sort, setSort] = useState({ by: "date", order: "desc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<LedgerPage | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [columns, setColumns] = useState<Column[]>(savedColumns);
  const [details, setDetails] = useState<LedgerRow | null>(null);
  const [retry, setRetry] = useState(0);
  const first = useRef(true);
  useEffect(() => { setSide(direction); setPage(1); }, [direction]);
  const change = (next: Partial<typeof blank>) => { setF((old) => ({ ...old, ...next })); setPage(1); if (next.view) setSelected([]); };

  const query = useMemo(() => new URLSearchParams({ ...f, direction: side, sort: sort.by, order: sort.order, page: String(page), pageSize: String(pageSize) }).toString(), [f, side, sort, page, pageSize]);
  const badDates = Boolean(f.from && f.to && f.from > f.to);
  useEffect(() => {
    if (badDates) return;
    const controller = new AbortController();
    setState("loading");
    const timer = window.setTimeout(() => {
      apiClient<LedgerPage>(`/finance/statement?${query}`, { signal: controller.signal, cache: "no-store" })
        .then((next) => { if (controller.signal.aborted) return; setData(next); setState("ready"); })
        .catch((e) => { if (controller.signal.aborted) return; setMessage(e?.message || "The ledger could not be loaded."); setState("error"); });
    }, first.current ? 0 : 250);
    first.current = false;
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, refreshKey, retry, badDates]);

  const rows = data?.rows || [];
  const selectable = rows.filter((r) => r.source !== "transfer").map((r) => r.id);
  const allOnPage = selectable.length > 0 && selectable.every((id) => selected.includes(id));
  const has = (c: Column) => columns.includes(c);
  const toggleColumn = (c: Column) => setColumns((old) => {
    const next = old.includes(c) ? old.filter((x) => x !== c) : [...old, c];
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* column choice is only a convenience */ }
    return next;
  });
  const sortBy = (by: string) => { setSort((old) => ({ by, order: old.by === by ? (old.order === "desc" ? "asc" : "desc") : by === "date" || by === "amount" ? "desc" : "asc" })); setPage(1); };
  const ariaSort = (by: string) => (sort.by === by ? (sort.order === "asc" ? "ascending" : "descending") : "none") as "ascending" | "descending" | "none";
  const SortHead = ({ by, children }: { by: string; children: string }) => <button type="button" className="fin-sort" onClick={() => sortBy(by)}>{children}{sort.by === by && (sort.order === "asc" ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />)}</button>;
  const outside = f.view !== "active";
  const active = Object.entries(f).some(([k, v]) => v !== (blank as any)[k]) || side !== direction;

  async function take(format: ReportFormat, chosen: boolean) {
    setBusy(format); setMessage("");
    try {
      const { view: _view, ...filters } = f;
      const name = await downloadReport(chosen ? { report: "selected", ids: selected } : { report: outside ? "archived" : "general-ledger", ...filters, direction: side }, format);
      setMessage(`Downloaded ${name}`);
    } catch (e: any) { setMessage(e?.message || "The report could not be made."); }
    finally { setBusy(""); }
  }
  const Exports = ({ chosen }: { chosen: boolean }) => <>{(["xlsx", "csv", "pdf"] as const).map((x) => <button key={x} type="button" className="fin-btn" disabled={Boolean(busy) || badDates || (chosen ? !selected.length : !data?.total)} onClick={() => void take(x, chosen)}><Download size={17} aria-hidden />{busy === x ? "Preparing…" : x === "xlsx" ? "Excel" : x.toUpperCase()}</button>)}</>;

  return <div className="fin-stack">
    <section className="fin-card fin-stack" aria-label="Ledger filters">
      <div className="fin-filters">
        <label className="fin-field fin-wide fin-search">Search<input type="search" value={f.q} placeholder="Name, member, receipt or reference" onChange={(e) => change({ q: e.target.value })} /></label>
        <label className="fin-field">From<input type="date" value={f.from} onChange={(e) => change({ from: e.target.value })} /></label>
        <label className="fin-field">To<input type="date" value={f.to} onChange={(e) => change({ to: e.target.value })} /></label>
        <label className="fin-field">Account<select value={f.account} onChange={(e) => change({ account: e.target.value })}><option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.isActive ? "" : " (archived)"}</option>)}<option value="unassigned">Not linked to an account</option></select></label>
        <label className="fin-field">Credit or debit<select value={side} onChange={(e) => { setSide(e.target.value as typeof side); setPage(1); }}><option value="all">Credit and debit</option><option value="credit">Credit (+) only</option><option value="debit">Debit (−) only</option></select></label>
        <label className="fin-field">Head<select value={f.category} onChange={(e) => change({ category: e.target.value })}><option value="">All heads</option>{(data?.categories || []).map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="fin-field">Type<select value={f.type} onChange={(e) => change({ type: e.target.value })}><option value="all">All types</option><option value="revenue">Income</option><option value="expense">Expense</option><option value="adjustment">Adjustment</option></select></label>
        <label className="fin-field">Records<select value={f.view} onChange={(e) => change({ view: e.target.value })}><option value="active">Verified ledger</option><option value="archived">Archived records</option>{isSuperAdmin && <option value="all">All records</option>}</select></label>
      </div>
      {badDates && <Notice kind="error">Choose an end date on or after the start date.</Notice>}
      <div className="fin-between">
        <div className="fin-row"><strong>{outside ? "Download records outside the balance" : active || side !== "all" ? "Download this filtered list" : "Download full ledger"}</strong><Exports chosen={false} /></div>
        <div className="fin-row">{active && <button type="button" className="fin-btn" onClick={() => { setF(blank); setSide(direction); setPage(1); setSelected([]); }}>Clear filters</button>}
          <Menu.Root><Menu.Trigger className="fin-btn"><Columns3 size={17} aria-hidden />Columns</Menu.Trigger><Menu.Portal><Menu.Content className="fin-menu" align="end" sideOffset={5}>{COLUMNS.map(([id, label]) => <Menu.CheckboxItem key={id} checked={has(id)} onCheckedChange={() => toggleColumn(id)} onSelect={(e) => e.preventDefault()}><span aria-hidden style={{ width: 18 }}>{has(id) ? "✓" : ""}</span>{label}</Menu.CheckboxItem>)}</Menu.Content></Menu.Portal></Menu.Root></div>
      </div>
      {selected.length > 0 && <div className="fin-row" role="group" aria-label="Selected transactions"><strong>{selected.length} selected</strong><Exports chosen /><button type="button" className="fin-btn" onClick={() => setSelected([])}>Clear selection</button></div>}
      <div aria-live="polite">{message && state !== "error" && <Notice kind="info">{message}</Notice>}</div>
    </section>

    {data && f.view !== "archived" && <dl className="fin-stats" style={{ margin: 0 }}>
      <div><dt>Opening balance</dt><dd>{rupees(data.opening)}</dd></div>
      <div><dt>Receipts (+)</dt><dd className="fin-plus">{rupees(data.receipts)}</dd></div>
      <div><dt>Payments (−)</dt><dd className="fin-minus">{rupees(data.payments)}</dd></div>
      <div><dt>Closing balance</dt><dd>{rupees(data.closing)}</dd></div>
    </dl>}
    {data?.filtered && f.view !== "archived" && <p>The four figures above are for every transaction in this period and account. The list below is filtered: receipts <strong>{rupees(data.listReceipts)}</strong>, payments <strong>{rupees(data.listPayments)}</strong>.</p>}

    {state === "error" ? <Notice kind="error">{message} <button type="button" className="fin-btn" onClick={() => setRetry((n) => n + 1)}>Try again</button></Notice> :
      <div className="fin-scroll fin-cards" tabIndex={0} role="region" aria-label="Ledger table" aria-busy={state === "loading"} style={{ opacity: state === "loading" && data ? 0.6 : 1 }}>
        <table className="fin-table" role="table"><caption className="fin-sr">General ledger with balance after each transaction</caption>
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} disabled={!selectable.length} onChange={() => setSelected((old) => (allOnPage ? old.filter((id) => !selectable.includes(id)) : [...new Set([...old, ...selectable])]))} /></th>
            <th scope="col" role="columnheader" aria-sort={ariaSort("date")}><SortHead by="date">Date</SortHead></th>
            {has("reference") && <th scope="col" role="columnheader">Transaction No.</th>}
            <th scope="col" role="columnheader" aria-sort={ariaSort("party")}><SortHead by="party">Name</SortHead></th>
            {has("head") && <th scope="col" role="columnheader" aria-sort={ariaSort("category")}><SortHead by="category">Head</SortHead></th>}
            {has("document") && <th scope="col" role="columnheader">Receipt / Voucher</th>}
            {has("method") && <th scope="col" role="columnheader">Method</th>}
            {has("account") && <th scope="col" role="columnheader">Account</th>}
            <th scope="col" role="columnheader" className="fin-num" aria-sort={ariaSort("amount")}><SortHead by="amount">Credit (+)</SortHead></th>
            <th scope="col" role="columnheader" className="fin-num">Debit (−)</th>
            <th scope="col" role="columnheader" className="fin-num">Balance</th>
            {has("status") && <th scope="col" role="columnheader">Status</th>}
            <th scope="col" role="columnheader">Actions</th>
          </tr></thead>
          <tbody role="rowgroup">{rows.map((r) => <tr key={r.id} role="row" data-selected={selected.includes(r.id)}>
            <td role="cell" data-label="Select">{r.source === "transfer" ? "" : <input type="checkbox" aria-label={`Select ${r.partyName}, ${dayText(r.day)}`} checked={selected.includes(r.id)} onChange={() => setSelected((old) => (old.includes(r.id) ? old.filter((x) => x !== r.id) : [...old, r.id]))} />}</td>
            <td role="cell" data-label="Date" style={{ whiteSpace: "nowrap" }}>{dayText(r.day)}</td>
            {has("reference") && <td role="cell" data-label="Transaction No.">{r.transactionNo}</td>}
            <td role="cell" data-label="Name"><span><strong>{r.partyName}</strong>{r.member?.memberNo && <small>{r.member.memberNo}</small>}{statusText(r) !== "Verified" && r.source !== "transfer" && <small><b>{statusText(r)}</b>, not in the balance</small>}</span></td>
            {has("head") && <td role="cell" data-label="Head">{r.category}</td>}
            {has("document") && <td role="cell" data-label="Receipt / Voucher">{r.receiptNo || r.voucherNo || r.transactionNo}</td>}
            {has("method") && <td role="cell" data-label="Method">{r.paymentMethod || "—"}</td>}
            {has("account") && <td role="cell" data-label="Account">{r.custodian?.name || (r.source === "transfer" ? "—" : "Not linked")}</td>}
            <td role="cell" data-label="Credit (+)" className="fin-num"><Money value={r.direction === "credit" ? r.amount : 0} /></td>
            <td role="cell" data-label="Debit (−)" className="fin-num"><Money value={r.direction === "debit" ? -r.amount : 0} /></td>
            <td role="cell" data-label="Balance" className="fin-num"><strong>{r.balance == null ? "—" : rupees(r.balance)}</strong></td>
            {has("status") && <td role="cell" data-label="Status">{statusText(r)}</td>}
            <td role="cell" data-label="Actions">
              <Menu.Root><Menu.Trigger className="fin-btn" onFocus={(e) => { lastMenuButton.current = e.currentTarget; }} style={{ padding: 8, minWidth: 44 }} aria-label={`Actions for ${r.partyName}, ${r.receiptNo || r.voucherNo || r.transactionNo}`}><MoreVertical size={18} aria-hidden /></Menu.Trigger>
                <Menu.Portal><Menu.Content className="fin-menu" align="end" sideOffset={4}>
                  <Menu.Item onSelect={() => setDetails(r)}><Eye size={17} aria-hidden />View details</Menu.Item>
                  {r.proofUrl && <Menu.Item onSelect={() => void openDocument(r.proofUrl!)}><FileText size={17} aria-hidden />Proof</Menu.Item>}
                  {r.source === "ledger" && <Menu.Item onSelect={() => onPdf(r)}><Download size={17} aria-hidden />{r.direction === "debit" ? "Voucher PDF" : "Receipt PDF"}</Menu.Item>}
                  {r.source === "ledger" && <Menu.Item onSelect={() => onAudit(r)}><History size={17} aria-hidden />Audit history</Menu.Item>}
                  {r.source === "ledger" && isSuperAdmin && r.status !== "void" && <><Menu.Item onSelect={() => onEdit(r)}><Edit2 size={17} aria-hidden />Edit with reason</Menu.Item><Menu.Item className="fin-danger" onSelect={() => onArchive(r)}><Archive size={17} aria-hidden />Archive</Menu.Item></>}
                  {r.source === "ledger" && isSuperAdmin && r.status === "void" && <Menu.Item onSelect={() => onRestore(r)}><RotateCcw size={17} aria-hidden />Restore</Menu.Item>}
                </Menu.Content></Menu.Portal></Menu.Root>
            </td>
          </tr>)}
          {!rows.length && <tr role="row"><td role="cell" className="fin-empty" colSpan={7 + columns.length}>{state === "loading" ? "Loading the ledger…" : active || side !== "all" ? "No transactions match these filters." : "No transactions in the ledger yet."}</td></tr>}</tbody>
        </table>
      </div>}

    {data && data.total > 0 && <nav className="fin-between" aria-label="Ledger pages">
      <span>{(data.page - 1) * data.pageSize + 1} to {Math.min(data.page * data.pageSize, data.total)} of {data.total}</span>
      <div className="fin-row"><label className="fin-row" style={{ fontWeight: 700 }}>Rows<select style={{ width: 84 }} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select></label>
        <button type="button" className="fin-btn" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</button><span>Page {data.page} of {data.pages}</span><button type="button" className="fin-btn" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button></div>
    </nav>}

    <Dialog.Root open={Boolean(details)} onOpenChange={(open) => { if (!open) setDetails(null); }}><Dialog.Portal><Dialog.Overlay className="fin-overlay" /><Dialog.Content className="fin-dialog" onCloseAutoFocus={returnFocus} aria-describedby={undefined}>
      {details && <><div className="fin-between" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><Dialog.Title style={{ margin: 0, fontSize: 20 }}>{details.partyName}</Dialog.Title><Dialog.Close className="fin-btn" aria-label="Close details"><X size={18} aria-hidden /></Dialog.Close></div>
        <dl>{([["Amount", <Money key="m" value={details.direction === "debit" ? -details.amount : details.amount} />], ["Balance after this", details.balance == null ? "Not in the balance" : rupees(details.balance)], ["Date", dayText(details.day)], ["Status", statusText(details)], ["Head", details.category], ["Type", plain(details.type)], ["Transaction No.", details.transactionNo], ["Receipt / Voucher", details.receiptNo || details.voucherNo], ["Member", details.member && `${details.member.fullName} (${details.member.memberNo})`], ["Sender on slip", details.paymentSenderName], ["Payment method", details.paymentMethod], ["Bank reference", details.externalReference], ["Cash book No.", details.cashBookNo], ["Account", details.custodian?.name || (details.source === "transfer" ? details.partyName : "Not linked")], ["Received / paid by", details.handledByName && `${details.handledByName}${details.handledByRole ? ` (${plain(details.handledByRole)})` : ""}`], ["Recorded by", details.issuedByName], ["Remarks", details.description]] as Array<[string, any]>).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{details.proofUrl && <button type="button" className="fin-btn" onClick={() => void openDocument(details.proofUrl!)}>Open proof</button>}{(details.supportingDocuments || []).map((url, i) => <button key={url} type="button" className="fin-btn" onClick={() => void openDocument(url)}>Supporting document {i + 1}</button>)}</div></>}
    </Dialog.Content></Dialog.Portal></Dialog.Root>
  </div>;
}
