import { openDocument } from "../lib/openDocument";
import { MatrimonialCashIntake } from "../components/admin/MatrimonialCashIntake";

import { apiClient } from "../lib/apiClient";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, CheckCircle2, CircleDollarSign, Download, Edit2, Eye, FileCheck2, History,
  Landmark, Lock, Plus, ReceiptText, RefreshCw, RotateCcw, Save, ShieldCheck, Trash2,
  Upload, WalletCards, X, XCircle,
} from "lucide-react";
import { useAdmin } from "../context/AdminContext";
import { smartSearchSort } from "../lib/searchUtils";
import { uploadFile } from "../lib/upload";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import {
  cancelFinanceInternalTransfer, confirmFinanceInternalTransfer, createFinanceCustodian, createFinanceHead,
  createFinanceInternalTransfer, createFinanceTransaction, createPaymentSubmission, fetchFinanceAudit, changeFinanceCustodian,
  fetchFinanceCustodians, fetchFinanceCustodySummary, fetchFinanceHeads, fetchFinanceInternalTransfers,
  fetchFinanceLedger, fetchFinanceMembers, fetchFinanceOfficers, fetchFinanceSummary, fetchPaymentSubmissions,
  financeReceiptUrl, FinanceAuditRow, FinanceCustodian, FinanceCustodySummary, FinanceHead, FinanceInternalTransfer,
  FinanceLedgerRow, FinanceLedgerView, FinanceMember, FinanceOfficer, FinanceSummary, PaymentSubmission,
  PaymentSubmissionStatus, restoreFinanceTransaction, reviewPaymentSubmission, updateFinanceTransaction,
  voidFinanceTransaction,
} from "../lib/financeStore";
import { PendingFeeWaivers } from "../components/admin/FeeWaiverPanel";

const GREEN = "#1a4d2e";
const DARK = "#0d4328";
const GOLD = "#c8a04a";
const BG = "#f8f5ef";
const BORDER = "#e8e2d7";
const panel: React.CSSProperties = { background: "#fff", border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 8px 30px rgba(25,61,41,.06)", padding: 20 };
const field: React.CSSProperties = { width: "100%", minHeight: 42, border: `1px solid ${BORDER}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, color: "#333", background: "#fff", boxSizing: "border-box" };
const label: React.CSSProperties = { display: "block", color: GREEN, fontSize: 14, fontWeight: 800, marginBottom: 6 };
const primary: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 14px", fontSize: 14, fontWeight: 800, cursor: "pointer" };
const secondary: React.CSSProperties = { ...primary, background: "white", color: GREEN, border: `1px solid rgba(21,90,53,.28)` };

function money(value: number, currency = "PKR") {
  if (currency && currency.toUpperCase() !== "PKR") return `${currency.toUpperCase()} ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
  return `Rs. ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}
function dateOnly(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toISOString().slice(0, 10); }
function shownDate(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-GB"); }
function csvCell(value: unknown) {
  const text = String(value ?? "").replace(/\r?\n/g, " ").trim();
  return `"${text.replace(/"/g, '""')}"`;
}
function Field({ title, children }: { title: string; children: React.ReactNode }) { return <div><label style={label}>{title}</label>{children}</div>; }

const blankForm = () => ({
  type: "revenue" as "revenue" | "expense" | "adjustment",
  direction: "credit" as "credit" | "debit",
  memberId: "", partyName: "", paymentSenderName: "", category: "Annual Membership Fee", amount: "1000", currency: "PKR", paymentMethod: "Bank Transfer",
  cashBookNo: "", externalReference: "", description: "", transactionDate: new Date().toISOString().slice(0, 10), handledByAssignmentId: "", custodianId: "",
  proofUrl: "", supportingDocuments: [] as string[],
});

type PeriodTotals = Pick<FinanceSummary, "credits" | "debits" | "balance" | "count">;

function PostedLedgerChart({ summary }: { summary: FinanceSummary }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [result, setResult] = useState<PeriodTotals | null>(null);
  const [failed, setFailed] = useState(false);
  const invalid = !!(from && to && from > to);
  useEffect(() => {
    setFailed(false);
    setResult(null);
    if (invalid || (!from && !to)) return;
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    apiClient<PeriodTotals>(`/finance/summary?${query}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [from, to, invalid, summary]);
  const totals = from || to ? result : summary;
  return <section style={panel} aria-label="Posted ledger chart">
    <h2 style={{ color: GREEN, fontSize: 18 }}>Posted receipts and payments</h2>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
      <label>From (PKT) <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label>Through (PKT) <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <button onClick={() => { setFrom(""); setTo(""); }}>All dates</button>
    </div>
    <div aria-live="polite" style={{ marginTop: 14 }}>
      {invalid ? "Choose an end date on or after the start." : failed ? "Could not load the selected period."
        : !totals ? "Loading posted entries…" : !totals.count ? "No posted entries in this period." : <>
          {(["credits", "debits"] as const).map(key => <div key={key}>
            {key === "credits" ? "Receipts" : "Payments"} · {money(totals[key])}
            <div style={{ margin: "5px 0 12px", height: 10, borderRadius: 5, background: key === "credits" ? GREEN : "#a76723",
              width: (100 * totals[key] / (Math.max(totals.credits, totals.debits) || 1)) + "%" }} />
          </div>)}
          <strong>Net movement · {money(totals.balance)}</strong> · {totals.count} entries
        </>}
    </div>
  </section>;
}

export function AdminFinancePage() {
  const { role } = useAdmin();
  const isAdmin = ["admin", "super_admin", "finance_secretary", "assistant_finance_secretary"].includes(role || "");
  const isSuperAdmin = role === "super_admin";
  const sections=["finance-overview","finance-accounts","finance-queue","finance-entry","finance-ledger"];
  const requestedSection=()=>{const hash=window.location.hash.slice(1);return hash==="matrimonial-intake"||(new URLSearchParams(window.location.search).has("matrimonialCaseId")&&!hash)?"finance-entry":sections.includes(hash)?hash:"finance-overview"};
  const [workspace,setWorkspace]=useState(requestedSection);
  const [entryMode,setEntryMode]=useState<"general"|"matrimonial">(()=>new URLSearchParams(window.location.search).has("matrimonialCaseId")||window.location.hash==="#matrimonial-intake"?"matrimonial":"general");
  useEffect(()=>{const change=()=>{setWorkspace(requestedSection());if(window.location.hash==="#matrimonial-intake")setEntryMode("matrimonial")};window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change)},[]);
  function openWorkspace(next:string){setWorkspace(next);window.history.replaceState(null,"",window.location.pathname+window.location.search+"#"+next);window.scrollTo({top:0,behavior:"smooth"});}
  const [singleOffice,setSingleOffice]=useState(false);
  useEffect(()=>{let live=true;setSingleOffice(false);if(isSuperAdmin)apiClient<{enabled:boolean}>("/finance/payment-submissions?view=single_super_admin_mode",{cache:"no-store"}).then(v=>{if(live)setSingleOffice(v.enabled===true)}).catch(()=>{});return()=>{live=false}},[isSuperAdmin]);
  const canConfirmInternalTransfer = ["super_admin", "finance_secretary", "assistant_finance_secretary"].includes(String(role));
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [ledger, setLedger] = useState<FinanceLedgerRow[]>([]);
  const [members, setMembers] = useState<FinanceMember[]>([]);
  const [memberLoading, setMemberLoading] = useState(true);
  const [memberError, setMemberError] = useState("");
  const memberRequest = useRef(0);
  const [heads, setHeads] = useState<FinanceHead[]>([]);
  const [officers, setOfficers] = useState<FinanceOfficer[]>([]);
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [custodians, setCustodians] = useState<FinanceCustodian[]>([]);
  const [custodySummary, setCustodySummary] = useState<FinanceCustodySummary>({ rows: [], unassigned: 0, total: 0 });
  const [transfers, setTransfers] = useState<FinanceInternalTransfer[]>([]);
  const [paymentCustodianIds, setPaymentCustodianIds] = useState<Record<string,string>>({});
  const [accountAction,setAccountAction]=useState<"list"|"create"|"transfer"|"history"|"archive"|"edit">("list");
  const [accountReason,setAccountReason]=useState("");
  const [selectedAccountId,setSelectedAccountId]=useState("");
  const [newCustodian, setNewCustodian] = useState({ name: "", kind: "person" as FinanceCustodian["kind"], accountLabel: "" });
  const [transferForm, setTransferForm] = useState({ fromCustodianId: "", toCustodianId: "", amount: "", paymentMethod: "Bank Transfer", externalReference: "", remarks: "" });
  const [paymentStatus, setPaymentStatus] = useState<PaymentSubmissionStatus>("pending");
  const [paymentQuery, setPaymentQuery] = useState("");
  const [form, setForm] = useState(blankForm());
  const [editingId, setEditingId] = useState("");
  const [memberQuery, setMemberQuery] = useState("");
  const [memberSearchOpen, setMemberSearchOpen] = useState(false);
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [ledgerType, setLedgerType] = useState("all");
  const [ledgerDirection, setLedgerDirection] = useState<"all" | "credit" | "debit">("all");
  const [ledgerView, setLedgerView] = useState<FinanceLedgerView>("active");
  const [selectedLedgerIds, setSelectedLedgerIds] = useState<string[]>([]);
  const [showHeadForm, setShowHeadForm] = useState(false);
  const [newHead, setNewHead] = useState({ name: "", defaultAmount: "", notes: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [reviewingId, setReviewingId] = useState("");
  const [selectedPaymentId,setSelectedPaymentId]=useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [auditFor, setAuditFor] = useState<FinanceLedgerRow | null>(null);
  const [auditRows, setAuditRows] = useState<FinanceAuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const visibleMembers = useMemo(() => smartSearchSort(
    members,
    memberQuery,
    (m) => [m.fullName, m.memberNo, m.email],
    (m) => m.fullName,
  ), [members, memberQuery]);
  const visibleHeads = useMemo(() => heads.filter((h) => h.kind === form.type && h.isActive), [heads, form.type]);
  const selectedMember = useMemo(() => members.find((m) => m.id === form.memberId) || null, [members, form.memberId]);
  const visibleLedger = useMemo(() => ledger.filter((row) => ledgerDirection === "all" || row.direction === ledgerDirection), [ledger, ledgerDirection]);
  const selectedLedgerRows = useMemo(() => ledger.filter((row) => selectedLedgerIds.includes(row.id)), [ledger, selectedLedgerIds]);
  const selectedPayment=payments.find(row=>row.id===selectedPaymentId);
  const selectedAccount=custodySummary.rows.find(row=>row.id===selectedAccountId);
  const editingAccount=custodians.find(row=>row.id===selectedAccountId);
  const workspaceTitle:Record<string,string>={"finance-overview":"Overview","finance-accounts":"Accounts & transfers","finance-queue":"Payment verification","finance-entry":"Receipts & vouchers","finance-ledger":"Ledger & reports"};
  function drillLedger(direction:"all"|"credit"|"debit"){setLedgerQuery("");setLedgerType("all");setLedgerView("active");setLedgerDirection(direction);openWorkspace("finance-ledger");}
  function openPending(){setPaymentQuery("");setPaymentStatus("pending");setSelectedPaymentId("");openWorkspace("finance-queue");}

  // GOV-02/04/06/09: a separate member directory request must not be
  // discarded when an unrelated finance dashboard endpoint fails.
  async function loadMembers() {
    const request = ++memberRequest.current;
    setMemberLoading(true); setMemberError("");
    try {
      const rows = await fetchFinanceMembers();
      if (!Array.isArray(rows)) throw new Error("Member directory returned an invalid response.");
      if (request === memberRequest.current) setMembers(rows);
    } catch {
      if (request === memberRequest.current) {
        setMembers([]);
        setMemberError("Member directory unavailable. Retry search without clearing this form.");
      }
    } finally {
      if (request === memberRequest.current) setMemberLoading(false);
    }
  }

  async function load(includeLedger = true) {
    if (!isAdmin) return;
    setLoading(true); setError("");
    const directory = loadMembers();
    try {
      const [h, o, s, queue, custodianRows, custody, transferRows] = await Promise.all([
        fetchFinanceHeads(), fetchFinanceOfficers(), fetchFinanceSummary(), fetchPaymentSubmissions(paymentStatus, paymentQuery),
        fetchFinanceCustodians(), fetchFinanceCustodySummary(), fetchFinanceInternalTransfers(),
      ]);
      setHeads(h); setOfficers(o); setSummary(s); setPayments(queue);
      setCustodians(custodianRows); setCustodySummary(custody); setTransfers(transferRows);
      if (includeLedger) setLedger(await fetchFinanceLedger(ledgerQuery, ledgerType, ledgerView));
    } catch (e: any) { setError(e?.message || "Finance records could not be loaded."); }
    finally { await directory; setLoading(false); }
  }

  useEffect(() => { void load(); return () => { memberRequest.current++; }; }, [isAdmin]);
  useEffect(() => {
    if (!isAdmin) return;
    const timer = window.setTimeout(() => fetchFinanceLedger(ledgerQuery, ledgerType, ledgerView).then(setLedger).catch((e) => setError(e?.message || "Ledger search failed.")), 180);
    return () => window.clearTimeout(timer);
  }, [ledgerQuery, ledgerType, ledgerView, isAdmin]);
  useEffect(() => {
    if (!isAdmin) return;
    const timer = window.setTimeout(() => fetchPaymentSubmissions(paymentStatus, paymentQuery).then(setPayments).catch((e) => setError(e?.message || "Payment verification queue could not be loaded.")), 180);
    return () => window.clearTimeout(timer);
  }, [paymentStatus, paymentQuery, isAdmin]);

  if (!isAdmin) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center",background:BG}}><div style={{...panel,textAlign:"center",maxWidth:430}}><ShieldCheck color={GOLD} size={40}/><h2 style={{color:GREEN}}>Admin sign-in required</h2><button style={primary} onClick={()=>location.assign("/admin")}>Open Admin Login</button></div></div>;

  function flash(text: string) { setSuccess(text); window.setTimeout(() => setSuccess(""), 3500); }
  function resetForm() { setEditingId(""); setMemberQuery(""); setMemberSearchOpen(false); setForm(blankForm()); }

  function selectType(type: "revenue" | "expense" | "adjustment") {
    setEntryMode("general");
    const first = heads.find((h) => h.kind === type && h.isActive);
    setForm({
      ...form,
      type,
      direction: type === "expense" ? "debit" : type === "revenue" ? "credit" : form.direction,
      category: first?.name || (type === "expense" ? "Office Expense" : type === "adjustment" ? "Adjustment" : "Annual Membership Fee"),
      amount: first?.defaultAmount != null ? String(first.defaultAmount) : "",
      paymentMethod: type === "expense" ? "Cash" : form.paymentMethod,
    });
  }
  function selectHead(name: string) {
    const head = heads.find((h) => h.kind === form.type && h.name === name);
    setForm({ ...form, category: name, amount: head?.defaultAmount != null ? String(head.defaultAmount) : form.amount });
  }
  function selectMember(id: string) {
    const m = members.find((x) => x.id === id);
    let category = form.category, amount = form.amount;
    if (form.type === "revenue" && m?.membershipType === "ordinary") { category = "Annual Membership Fee"; amount = "1000"; }
    if (form.type === "revenue" && m?.membershipType === "life") { category = "Life Membership Fee"; amount = "3000"; }
    setForm({ ...form, memberId: id, partyName: m?.fullName || form.partyName, category, amount });
    setMemberQuery(m ? `${m.fullName} · ${m.memberNo}` : "");
    setMemberSearchOpen(false);
  }

  async function handleProofUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setError("");
    try {
      const url = await uploadFile(file, form.type === "expense" ? "finance-expense-proof" : "finance-payment-proof");
      setForm((old) => ({ ...old, proofUrl: url }));
    } catch (e: any) { setError(e?.message || "Proof upload failed."); }
    finally { setUploading(false); e.target.value = ""; }
  }

  async function saveHead() {
    setError("");
    try {
      if (newHead.name.trim().length < 2) throw new Error("Enter a finance head name.");
      const defaultAmount = newHead.defaultAmount.trim() ? Number(newHead.defaultAmount) : null;
      if (defaultAmount != null && (!Number.isFinite(defaultAmount) || defaultAmount <= 0)) throw new Error("Default amount must be greater than zero.");
      const created = await createFinanceHead({ name: newHead.name.trim(), kind: form.type, defaultAmount, notes: newHead.notes.trim() || null });
      const fresh = await fetchFinanceHeads(); setHeads(fresh);
      setForm({ ...form, category: created.name, amount: created.defaultAmount != null ? String(created.defaultAmount) : form.amount });
      setNewHead({ name: "", defaultAmount: "", notes: "" }); setShowHeadForm(false); flash("New finance head saved for future use.");
    } catch (e: any) { setError(e?.message || "Could not create finance head."); }
  }

  async function saveTransaction() {
    setError(""); setSaving(true);
    try {
      if (editingId && !isSuperAdmin) throw new Error("Posted ledger entries are locked. Only Super Admin can edit them.");
      const amount = Number(form.amount);
      if (!form.partyName.trim()) throw new Error("Enter payer / payee name.");
      if (!form.category.trim()) throw new Error("Select a finance head.");
      if(!editingId&&form.type==="revenue"&&/^matrimonial(?:\s|$)/i.test(form.category.trim()))throw new Error("Select Matrimonial case payment · Credit and link the existing case before submitting a matrimonial fee.");
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid amount greater than zero.");
      if (form.category.trim().toLowerCase() === "contribution" && form.description.trim().length < 3) throw new Error("For Contribution, write its purpose in Remarks / Purpose.");
      if (!editingId && !form.proofUrl) throw new Error(form.type === "expense" ? "Upload expense proof / voucher before posting." : "Upload the payment slip/proof before submitting it for verification.");
      if (!editingId && form.type !== "revenue" && !form.custodianId && !isSuperAdmin) {
        throw new Error("Select the account / custodian from which this money was paid. Only Super Admin may bypass this requirement.");
      }

      if (!editingId && form.type === "revenue") {
        if (form.paymentSenderName.trim().length < 2) throw new Error("Enter the sender/account-holder name exactly as shown on the payment proof.");
        await createPaymentSubmission({
          sourceType: "manual_revenue",
          memberId: form.memberId || null,
          payerName: form.partyName.trim(),
          senderName: form.paymentSenderName.trim(),
          category: form.category,
          amount,
          currency: form.currency || "PKR",
          paymentMethod: form.paymentMethod || null,
          transactionReference: form.externalReference || null,
          proofUrl: form.proofUrl,
          supportingDocuments: form.supportingDocuments,
          description: form.description || null,
        });
        resetForm(); setPaymentStatus("pending"); setPaymentQuery(""); openWorkspace("finance-queue"); await load();
        flash("Payment submitted to Verification Queue. It has NOT been added to ledger totals. Finance approval is required first.");
        return;
      }

      let correctionReason: string | null = null;
      let reconcileMembership=false;
      if (editingId) {
        correctionReason = prompt("Reason for this Super Admin correction (required for audit):", "Correct account / custodian allocation.")?.trim() || "";
        if (correctionReason.length < 3) throw new Error("Enter a correction reason for the audit trail.");
        if(form.memberId&&form.type==="revenue"&&["Annual Membership Fee","Life Membership Fee","Patron Membership Fee"].includes(form.category)){
          reconcileMembership=window.confirm("Apply this corrected, verified membership fee receipt to the linked member category as well? Confirm the receipt proof and fee period. No new receipt or approval will be created.");
          if(!reconcileMembership&&!window.confirm("Save ledger correction only? The membership category will NOT be updated and may still need reconciliation."))return;
        }
      }
      const payload = {
        ...form,
        amount,
        memberId: form.memberId || null,
        handledByAssignmentId: form.handledByAssignmentId || null,
        direction: form.type === "expense" ? "debit" as const : form.type === "revenue" ? "credit" as const : form.direction,
        paymentSenderName: form.paymentSenderName || null,
        ...(editingId ? { correctionReason, reconcileMembership } : {}),
      };
      const corrected=editingId?await updateFinanceTransaction(editingId,payload):null;
      if(!editingId)await createFinanceTransaction(payload);
      const wasEdit = Boolean(editingId); resetForm(); await load();
      flash(wasEdit ? (corrected?.membershipSynced?"Ledger and member category reconciled. Existing receipt and audit history preserved.":reconcileMembership?"Ledger corrected; member category already reconciled.":"Ledger entry corrected by Super Admin. Membership category not changed; audit history preserved.") : "Expense / adjustment posted and locked with permanent evidence and document number.");
    } catch (e: any) { setError(e?.message || "Could not save finance record."); }
    finally { setSaving(false); }
  }

  function editRow(row: FinanceLedgerRow) {
    if (!isSuperAdmin || row.source !== "ledger" || row.status === "void") return;
    const officer = officers.find((o) => o.memberId === row.handledByMemberId && (!row.handledByRole || o.role === row.handledByRole));
    setEntryMode("general");openWorkspace("finance-entry");setEditingId(row.id); setMemberQuery(row.member?.fullName || row.partyName);
    setForm({
      type: row.type, direction: row.direction, memberId: row.memberId || "", partyName: row.partyName,
      paymentSenderName: row.paymentSenderName || "", category: row.category, amount: String(row.amount), currency: "PKR",
      paymentMethod: row.paymentMethod || "Cash", cashBookNo: row.cashBookNo || "", externalReference: row.externalReference || "",
      description: row.description || "", transactionDate: dateOnly(row.transactionDate), handledByAssignmentId: officer?.id || "", custodianId: row.custodianId || "",
      proofUrl: row.proofUrl || "", supportingDocuments: row.supportingDocuments || [],
    });
    window.scrollTo({top:0,behavior:"smooth"});
  }

  async function reviewPayment(row: PaymentSubmission, action: "approve" | "reject") {
    if (row.status !== "pending") return;
    setReviewingId(row.id); setError("");
    try {
      if (action === "reject") {
        const note = prompt("Reason for rejecting this payment proof?", "Payment proof/reference did not match accounts.");
        if (!note || note.trim().length < 3) return;
        await reviewPaymentSubmission(row.id, { action: "reject", reviewNote: note.trim() });
        await load(); flash("Payment rejected. It remains in audit history and was not added to the ledger.");
        return;
      }
      const cashBookNo = prompt("Cash / C-in-book number (optional, recommended):", row.cashBookNo || "") ?? "";
      const note = prompt("Verification note:", "Slip/reference matched with accounts.");
      if(note===null)return;
      let singleOfficerReason:string|undefined;
      if(singleOffice&&row.sourceType==="matrimonial"&&row.submittedByAdminId){const reason=prompt("If reviewing your own entry, record the single-office reason after checking actual proof (at least 10 characters). Leave blank for independent review:");if(reason===null)return;if(reason.trim()){if(reason.trim().length<10)throw new Error("Enter at least 10 characters for single-officer review.");singleOfficerReason=reason.trim();}}
      let ledgerAmount: number | null = null;
      if (String(row.currency || "PKR").toUpperCase() !== "PKR") {
        const raw = prompt(`Payment is ${row.currency} ${row.amount}. Enter verified PKR-equivalent amount for the rupee ledger:`);
        if (!raw) return;
        ledgerAmount = Number(raw.replace(/,/g, ""));
        if (!Number.isFinite(ledgerAmount) || ledgerAmount <= 0) throw new Error("A valid PKR-equivalent amount is required.");
      }
      const custodianId = paymentCustodianIds[row.id] || "";
      if (!custodianId && !isSuperAdmin) throw new Error("Select where this money was actually received before approving it. Only Super Admin may bypass this requirement.");
      await reviewPaymentSubmission(row.id, { action: "approve", cashBookNo: cashBookNo.trim() || null, reviewNote: note.trim() || null, ledgerAmount, custodianId: custodianId || null, singleOfficerReason });
      await load(); flash("Payment verified. A locked receipt/ledger entry has now been created and source payment status updated.");
    } catch (e: any) { setError(e?.message || "Payment review failed."); }
    finally { setReviewingId(""); }
  }

  async function downloadPdf(row: FinanceLedgerRow) {
    try {
      const response = await fetch(financeReceiptUrl(row.id), { headers: { Authorization: `Bearer ${sessionStorage.getItem("araian_admin_token") || ""}` } });
      if (!response.ok) throw new Error("Receipt / voucher PDF could not be generated.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = `${row.receiptNo || row.voucherNo || row.transactionNo}.pdf`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e?.message || "PDF download failed."); }
  }

  async function openAudit(row: FinanceLedgerRow) {
    if (row.source !== "ledger") return;
    setAuditFor(row); setAuditLoading(true); setAuditRows([]); setError("");
    try { setAuditRows(await fetchFinanceAudit(row.id)); }
    catch (e: any) { setError(e?.message || "Audit history could not be loaded."); }
    finally { setAuditLoading(false); }
  }

  async function archiveRow(row: FinanceLedgerRow) {
    if (!isSuperAdmin) return;
    const reason = prompt("Reason for archiving this transaction? The record will remain in Audit / Archived Records.");
    if (!reason || reason.trim().length < 3) return;
    try { await voidFinanceTransaction(row.id, reason.trim()); await load(); flash("Transaction archived. It remains permanently available in Archived Records and Audit History."); }
    catch (e: any) { setError(e?.message || "Could not archive transaction."); }
  }

  function toggleLedgerRow(id: string) {
    setSelectedLedgerIds((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }

  function toggleAllVisibleLedger() {
    const ids = visibleLedger.map((row) => row.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedLedgerIds.includes(id));
    setSelectedLedgerIds((current) => allSelected
      ? current.filter((id) => !ids.includes(id))
      : Array.from(new Set([...current, ...ids])));
  }

  function exportLedgerCsv(rows: FinanceLedgerRow[], filename: string) {
    if (!rows.length) { setError("Select at least one ledger row to export."); return; }
    const header = ["S.No.","Date","Direction","Party / Sender","Member No.","Head / Remarks","Receipt / Voucher","Cash Book","Amount","Payment Method","Reference","Received / Paid By","Status"];
    const lines = rows.map((row) => [
      row.serialNo ?? "Legacy",
      shownDate(row.transactionDate),
      row.direction === "credit" ? "Credit / Money Received" : "Debit / Money Paid",
      row.partyName,
      row.member?.memberNo || "",
      [row.category, row.description || ""].filter(Boolean).join(" - "),
      row.receiptNo || row.voucherNo || row.transactionNo,
      row.cashBookNo || "",
      row.amount,
      row.paymentMethod || "",
      row.externalReference || "",
      row.handledByName || row.issuedByName || "Legacy",
      row.status,
    ].map(csvCell).join(","));
    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...lines].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  async function changeAccount(action:"edit"|"archive"|"restore",row:FinanceCustodian){
    if(!isSuperAdmin||saving)return;
    setError("");
    if(!row.updatedAt){setError("Account revision unavailable; refresh records.");return;}
    const reason=action==="edit"?accountReason:window.prompt("Official reason for "+action+" (minimum 5 characters):");
    if(!reason||reason.trim().length<5){setError("Record an official reason of at least five characters.");return;}
    if(action!=="edit"&&!window.confirm(action==="archive"?"Archive this unused account? No records will be deleted.":"Restore this account?"))return;
    setSaving(true);
    try{
      const common={reason:reason.trim(),expectedUpdatedAt:row.updatedAt};
      await changeFinanceCustodian(row.id,action==="edit"?{...common,action,name:newCustodian.name.trim(),kind:newCustodian.kind,accountLabel:newCustodian.accountLabel.trim()||null}:{...common,action});
      setSelectedAccountId("");setAccountReason("");setAccountAction(action==="archive"?"archive":"list");await load(false);flash("Account record updated.");
    }catch(error:any){setError(error?.message||"Account update failed.");}finally{setSaving(false);}
  }
  async function saveCustodian() {
    setError("");
    try {
      if (newCustodian.name.trim().length < 2) throw new Error("Enter an account / custodian name.");
      await createFinanceCustodian({
        name: newCustodian.name.trim(),
        kind: newCustodian.kind,
        accountLabel: newCustodian.accountLabel.trim() || null,
      });
      setNewCustodian({ name: "", kind: "person", accountLabel: "" });
      await load(false);
      setAccountAction("list");flash("Account / custodian saved.");
    } catch (e: any) { setError(e?.message || "Could not save account / custodian."); }
  }

  async function saveInternalTransfer() {
    setError(""); setSaving(true);
    try {
      const amount = Number(transferForm.amount);
      if (!transferForm.fromCustodianId || !transferForm.toCustodianId) throw new Error("Select both source and destination.");
      if (transferForm.fromCustodianId === transferForm.toCustodianId) throw new Error("Source and destination must be different.");
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid transfer amount.");
      await createFinanceInternalTransfer({
        fromCustodianId: transferForm.fromCustodianId,
        toCustodianId: transferForm.toCustodianId,
        amount,
        paymentMethod: transferForm.paymentMethod || null,
        externalReference: transferForm.externalReference.trim() || null,
        remarks: transferForm.remarks.trim() || null,
        transferDate: new Date().toISOString(),
      });
      setTransferForm({ fromCustodianId: "", toCustodianId: "", amount: "", paymentMethod: "Bank Transfer", externalReference: "", remarks: "" });
      await load(false);
      setAccountAction("history");flash("Internal transfer recorded as Pending. It has not changed Anjuman's total funds.");
    } catch (e: any) { setError(e?.message || "Could not create internal transfer."); }
    finally { setSaving(false); }
  }

  async function confirmTransfer(row: FinanceInternalTransfer) {
    try {
      await confirmFinanceInternalTransfer(row.id);
      await load(false);
      flash("Internal transfer confirmed. Custodian balances moved, but total Anjuman funds stayed unchanged.");
    } catch (e: any) { setError(e?.message || "Could not confirm transfer."); }
  }

  async function cancelTransfer(row: FinanceInternalTransfer) {
    if (!isSuperAdmin) return;
    const reason = prompt("Reason for cancelling this pending transfer?");
    if (!reason || reason.trim().length < 3) return;
    try {
      await cancelFinanceInternalTransfer(row.id, reason.trim());
      await load(false);
      flash("Pending transfer cancelled with audit history retained.");
    } catch (e: any) { setError(e?.message || "Could not cancel transfer."); }
  }

  async function restoreRow(row: FinanceLedgerRow) {
    if (!isSuperAdmin) return;
    const reason = prompt("Reason for restoring this archived transaction?", "Restored after review");
    if (!reason || reason.trim().length < 3) return;
    try { await restoreFinanceTransaction(row.id, reason.trim()); await load(); flash("Transaction restored to the active ledger. Audit history remains intact."); }
    catch (e: any) { setError(e?.message || "Could not restore transaction."); }
  }

  return <div style={{minHeight:"100vh",background:BG,fontFamily:"Lato,Arial,sans-serif",color:"#333"}}>
    <style>{`.finance-workspace[hidden]{display:none!important}.finance-nav button:focus-visible{outline:3px solid #cda84d;outline-offset:2px}@media(max-width:850px){.finance-main{padding:16px!important}.finance-grid{grid-template-columns:1fr!important}.finance-cards{grid-template-columns:1fr 1fr!important}.finance-table{min-width:1200px}.finance-header{padding:18px 16px!important}.finance-actions{width:100%}.member-results{position:static!important;max-height:260px!important}.payment-table{min-width:620px}} @media(max-width:520px){.finance-cards{grid-template-columns:1fr!important}}`}</style>
    <header className="finance-header" style={{background:DARK,color:"white",borderBottom:`3px solid ${GOLD}`,padding:"22px 6vw",display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><div><h1 style={{fontFamily:"Playfair Display,Georgia,serif",fontSize:28,margin:0}}>Central Finance Control</h1><p style={{margin:"5px 0 0",opacity:.78,fontSize:12}}>Anjuman-e-Araian Faisalabad · Finance & Accounts</p></div><div className="finance-actions" style={{display:"flex",gap:8}}><button style={{...secondary,background:"transparent",color:"white",borderColor:"rgba(255,255,255,.3)"}} onClick={()=>location.assign("/admin/operations")}><ArrowLeft size={14}/> Governance</button><button style={{...secondary,background:"transparent",color:"white",borderColor:"rgba(255,255,255,.3)"}} onClick={()=>location.assign("/admin")}><ArrowLeft size={14}/> Main Admin</button></div></header>
    <main className="finance-main" style={{padding:"24px 4vw 60px",maxWidth:1440,margin:"0 auto"}}>
      <PendingFeeWaivers role={String(role||"")} />
      <nav className="finance-nav" aria-label="Finance sections" style={{display:"flex",gap:8,flexWrap:"wrap",padding:8,background:"white",border:`1px solid ${BORDER}`,borderRadius:12,marginBottom:16}}>{[["finance-overview","Overview"],["finance-accounts","Accounts & transfers"],["finance-queue","Payment verification"],["finance-entry","Receipts & vouchers"],["finance-ledger","Ledger & reports"]].map(([id,label])=><button key={id} type="button" aria-pressed={workspace===id} onClick={()=>openWorkspace(id)} style={{...(workspace===id?primary:secondary),minHeight:44}}>{label}</button>)}{isSuperAdmin&&<a href="/admin/settings#matrimonial-rate-list" style={{...secondary,textDecoration:"none",display:"inline-flex",alignItems:"center",minHeight:44}}>Rate list settings</a>}</nav>
      {isSuperAdmin&&<p role="status" style={{color:GREEN,fontSize:13}}>{singleOffice?"Central single-Super-Admin review enabled. Explicit reason and evidence required.":"Central administration access. Independent finance review is active."}</p>}
      <div aria-label="Current workspace" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:16}}><div><small style={{color:"#65756a"}}>Administration / Finance / {workspaceTitle[workspace]}</small><h2 style={{margin:"4px 0 0",color:GREEN,fontSize:24}}>{workspaceTitle[workspace]}</h2></div><button type="button" disabled={loading} style={secondary} onClick={()=>void load()}><RefreshCw size={15}/> {loading?"Refreshing…":"Refresh records"}</button></div>
      {error&&<div style={{padding:"11px 14px",borderRadius:9,background:"#fee2e2",color:"#991b1b",marginBottom:14,fontSize:12,fontWeight:700}}>{error}</div>}
      {success&&<div style={{padding:"11px 14px",borderRadius:9,background:"#dcfce7",color:"#166534",marginBottom:14,fontSize:12,fontWeight:700}}>{success}</div>}
      <div id="finance-overview" className="finance-workspace" hidden={workspace!=="finance-overview"} style={{scrollMarginTop:16}}>
      <div className="finance-cards" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:14,marginBottom:18}}>
        <FinanceMetric title="Total revenue" value={summary?money(summary.credits):null} icon={CircleDollarSign} description="Posted credits · open ledger" href="#finance-ledger" onOpen={()=>drillLedger("credit")}/>
        <FinanceMetric title="Total expenses" value={summary?money(summary.debits):null} icon={ReceiptText} description="Posted debits · open ledger" href="#finance-ledger" onOpen={()=>drillLedger("debit")}/>
        <FinanceMetric title="Current balance" value={summary?money(summary.balance):null} icon={Landmark} description="Open accounts and custody" href="#finance-accounts" onOpen={()=>openWorkspace("finance-accounts")}/>
        <FinanceMetric title="Pending verification" value={summary?.pendingPayments==null?null:String(summary.pendingPayments)} icon={WalletCards} description="Open approval work queue" href="#finance-queue" onOpen={openPending}/>
      </div>
      <div className="finance-cards" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:14,marginBottom:18}}><section style={panel}><h3 style={{margin:"0 0 10px",color:GREEN}}>Quick actions</h3><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" style={primary} onClick={()=>{selectType("revenue");openWorkspace("finance-entry")}}>New receipt</button><button type="button" style={secondary} onClick={()=>{selectType("expense");openWorkspace("finance-entry")}}>New voucher</button><button type="button" style={secondary} onClick={openPending}>Review pending</button></div></section><section style={panel}><h3 style={{margin:"0 0 10px",color:GREEN}}>Ledger & reports</h3><p style={{color:"#65756a",fontSize:14}}>Find verified transactions by party, reference, direction or finance head. Export or open existing receipt documents.</p><button type="button" style={secondary} onClick={()=>drillLedger("all")}>Open ledger & exports</button></section></div>
      {summary && <PostedLedgerChart summary={summary} />}
      {summary && <details style={{...panel, marginTop: 16}}><summary style={{color:GREEN,fontWeight:700,cursor:"pointer"}}>Historical membership payments · Information only</summary><p><strong>{summary.historicalRecordedMembers ?? "Unavailable"}</strong> active approved members marked Recorded; <strong>{summary.newlyRecordedMembers ?? "Unavailable"}</strong> explicitly confirmed through the historical action.</p><p><strong>{summary.historicalReceiptReferences ?? "Unavailable"}</strong> original receipt references confirmed; <strong>{summary.historicalNoticesAccepted ?? "Unavailable"}</strong> member notices accepted by SMTP (not confirmed inbox delivery).</p><p style={{fontSize:12}}>Payments received before the online system are membership-status records only. No new credit, balance movement, transaction serial or receipt is generated by this action.</p></details>}
      <details style={{...panel,marginTop:16}}><summary style={{fontWeight:700,color:GREEN,cursor:"pointer"}}>Payment control & accounting rules</summary><div style={{marginTop:12}}><div style={{padding:"11px 13px",border:"1px solid #d8c483",background:"#fff9e9",borderRadius:9,marginBottom:14,fontSize:12,color:"#4f5f55",display:"flex",gap:8,alignItems:"flex-start"}}><FileCheck2 size={17} color={GREEN}/><span><b>Payment control:</b> uploaded or manually entered revenue remains <b>Pending Verification</b> and is excluded from ledger totals. Finance/Accounts must open the slip, match sender/reference and approve it. Only then is a receipt and locked ledger entry created. Expenses require proof before posting.</span></div></div></details>
      </div>
      <section id="finance-accounts" className="finance-workspace" hidden={workspace!=="finance-accounts"} style={{...panel,marginBottom:18,borderColor:"#cfded4",scrollMarginTop:16}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap",marginBottom:12}}>
          <div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 4px"}}>Funds by Account / Custodian</h2><p style={{margin:0,color:"#777",fontSize:12}}>This is the official custody view. Internal transfers move money between holders/accounts only and never change Anjuman's total funds.</p></div>
          <div style={{fontSize:12,color:custodySummary.total===summary?.balance?GREEN:"#9a6700",fontWeight:800}}>Custody total: {money(custodySummary.total)} · Ledger balance: {summary ? money(summary.balance) : "Unavailable"}</div>
        </div>
        <nav aria-label="Account actions" style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>{([["list","Accounts list"],["create","Add account"],["transfer","New transfer"],["history","Transfer history"],["archive","Archived accounts"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={accountAction===id} style={accountAction===id?primary:secondary} onClick={()=>{setAccountAction(id);setSelectedAccountId("")}}>{label}</button>)}</nav>
        {accountAction==="list"&&<><div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:12,marginBottom:12}}>
          {custodySummary.rows.filter(row=>row.isActive).map((row)=><div key={row.id} style={{border:`1px solid ${BORDER}`,borderRadius:10,padding:12,background:BG}}><strong style={{color:GREEN,fontSize:12}}>{row.name}</strong><small style={{display:"block",color:"#888",marginTop:2}}>{row.accountLabel||row.kind.replace(/_/g," ")}</small><div style={{fontSize:23,fontWeight:800,color:"#26382d",marginTop:7}}>{money(row.balance)}</div><button type="button" style={{...secondary,marginTop:12}} onClick={()=>setSelectedAccountId(row.id)}>View account</button></div>)}
          {Math.abs(custodySummary.unassigned)>0.005&&<div style={{border:"1px solid #e9cc83",borderRadius:10,padding:12,background:"#fff9e9"}}><strong style={{color:"#8a6500",fontSize:12}}>Unassigned / needs allocation</strong><small style={{display:"block",color:"#8a6d22",marginTop:2}}>Verified ledger money not yet linked to a holder/account</small><div style={{fontSize:18,fontWeight:900,color:"#8a6500",marginTop:7}}>{money(custodySummary.unassigned)}</div></div>}
        </div>
        {selectedAccount&&<section style={{...panel,marginTop:12}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><h3 style={{margin:0,color:GREEN}}>{selectedAccount.name}</h3><button type="button" style={secondary} onClick={()=>setSelectedAccountId("")}>Close details</button></div><p>Account type: {selectedAccount.kind.replace(/_/g," ")} · {selectedAccount.isActive?"Active":"Inactive"}</p><p>Recorded label: {selectedAccount.accountLabel||"Not recorded"}</p><strong>{money(selectedAccount.balance)}</strong><div style={{marginTop:14}}><div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" style={secondary} onClick={()=>{setTransferForm(v=>({...v,fromCustodianId:selectedAccount.id}));setAccountAction("transfer")}}>Open transfer form</button>{isSuperAdmin&&editingAccount&&<><button type="button" style={secondary} onClick={()=>{setNewCustodian({name:editingAccount.name,kind:editingAccount.kind,accountLabel:editingAccount.accountLabel||""});setAccountReason("");setAccountAction("edit")}}>Edit account</button><button type="button" disabled={saving} style={secondary} onClick={()=>void changeAccount("archive",editingAccount)}>Archive account</button></>}</div></div></section>}</>}
        {accountAction==="archive"&&<section style={panel}><h3 style={{color:GREEN}}>Archived accounts</h3>{custodians.filter(x=>!x.isActive).length===0?<p>No archived accounts.</p>:custodians.filter(x=>!x.isActive).map(row=><div key={row.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",padding:12,borderBottom:`1px solid ${BORDER}`}}><span>{row.name} · {row.accountLabel||row.kind}</span>{isSuperAdmin&&<button type="button" disabled={saving} style={secondary} onClick={()=>void changeAccount("restore",row)}>Restore</button>}</div>)}</section>}
        {accountAction==="edit"&&editingAccount&&isSuperAdmin&&<section style={{...panel,maxWidth:620}}><h3 style={{color:GREEN}}>Edit account details</h3><div style={{display:"grid",gap:10}}><Field title="Account name"><input style={field} value={newCustodian.name} onChange={x=>setNewCustodian(v=>({...v,name:x.target.value}))}/></Field><Field title="Account type"><select style={field} value={newCustodian.kind} onChange={x=>setNewCustodian(v=>({...v,kind:x.target.value as FinanceCustodian["kind"]}))}>{["person","organization_account","cash","wallet","other"].map(k=><option key={k} value={k}>{k.replace(/_/g," ")}</option>)}</select></Field><Field title="Account label (not credentials)"><input style={field} value={newCustodian.accountLabel} onChange={x=>setNewCustodian(v=>({...v,accountLabel:x.target.value}))}/></Field><Field title="Official reason"><textarea style={field} value={accountReason} onChange={x=>setAccountReason(x.target.value)}/></Field><div style={{display:"flex",gap:8}}><button type="button" disabled={saving} style={primary} onClick={()=>void changeAccount("edit",editingAccount)}>Save account details</button><button type="button" style={secondary} onClick={()=>setAccountAction("list")}>Cancel</button></div></div></section>}
        {accountAction==="create"&&<div style={{background:BG,borderRadius:10,padding:16,border:`1px solid ${BORDER}`,maxWidth:620}}>
            <strong style={{color:GREEN,fontSize:12}}>Add account / custodian</strong>
            <div style={{display:"grid",gap:7,marginTop:8}}><input style={field} placeholder="e.g. Finance Secretary / Bank Account" value={newCustodian.name} onChange={(e)=>setNewCustodian({...newCustodian,name:e.target.value})}/><select style={field} value={newCustodian.kind} onChange={(e)=>setNewCustodian({...newCustodian,kind:e.target.value as any})}><option value="person">Person / Custodian</option><option value="organization_account">Organization Bank Account</option><option value="cash">Cash in Hand</option><option value="wallet">Wallet</option><option value="other">Other</option></select><input style={field} placeholder="Account label / last digits (optional)" value={newCustodian.accountLabel} onChange={(e)=>setNewCustodian({...newCustodian,accountLabel:e.target.value})}/><button style={primary} onClick={()=>void saveCustodian()}><Plus size={13}/> Save Custodian</button></div>
          </div>}
          {accountAction==="transfer"&&<div style={{background:BG,borderRadius:10,padding:16,border:`1px solid ${BORDER}`}}>
            <strong style={{color:GREEN,fontSize:14}}>Internal Transfer / Handover</strong>
            <div style={{color:"#777",fontSize:10,marginTop:3}}>Example: Atif → Finance Secretary. This changes custody only, not revenue, expense or total balance.</div>
            <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7,marginTop:8}}><select style={field} value={transferForm.fromCustodianId} onChange={(e)=>setTransferForm({...transferForm,fromCustodianId:e.target.value})}><option value="">From account / custodian</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select style={field} value={transferForm.toCustodianId} onChange={(e)=>setTransferForm({...transferForm,toCustodianId:e.target.value})}><option value="">To account / custodian</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><input style={field} type="number" min="0" placeholder="Amount" value={transferForm.amount} onChange={(e)=>setTransferForm({...transferForm,amount:e.target.value})}/><select style={field} value={transferForm.paymentMethod} onChange={(e)=>setTransferForm({...transferForm,paymentMethod:e.target.value})}><option>Bank Transfer</option><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Cheque</option><option>Other</option></select><input style={field} placeholder="Transfer reference" value={transferForm.externalReference} onChange={(e)=>setTransferForm({...transferForm,externalReference:e.target.value})}/><input style={field} placeholder="Remarks / handover details" value={transferForm.remarks} onChange={(e)=>setTransferForm({...transferForm,remarks:e.target.value})}/></div>
            <button disabled={saving} style={{...primary,marginTop:8}} onClick={()=>void saveInternalTransfer()}><WalletCards size={13}/> Record Internal Transfer</button>
          </div>}
        {accountAction==="history"&&!transfers.length&&<p style={{padding:16,color:"#65756a"}}>No transfer records in this view.</p>}
        {accountAction==="history"&&transfers.length>0&&<div style={{overflowX:"auto",marginTop:12}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}><thead><tr style={{background:BG}}>{["Transfer","Date","From","To","Amount","Status","Action"].map(h=><th key={h} style={{padding:8,textAlign:"left",color:"#777"}}>{h}</th>)}</tr></thead><tbody>{transfers.slice(0,12).map(t=><tr key={t.id} style={{borderTop:`1px solid ${BORDER}`}}><td style={{padding:8}}>{t.transferNo}</td><td style={{padding:8}}>{shownDate(t.transferDate)}</td><td style={{padding:8,fontWeight:800}}>{t.fromCustodian.name}</td><td style={{padding:8,fontWeight:800}}>{t.toCustodian.name}</td><td style={{padding:8,color:GREEN,fontWeight:900}}>{money(t.amount)}</td><td style={{padding:8}}><StatusPill status={t.status}/></td><td style={{padding:8}}>{t.status==="pending"?<div style={{display:"flex",gap:5}}>{canConfirmInternalTransfer?<button style={{...primary,padding:"6px 9px"}} onClick={()=>void confirmTransfer(t)}><CheckCircle2 size={11}/> Confirm Received</button>:<small style={{color:"#8a6500"}}>Awaiting Finance Secretary confirmation</small>}{isSuperAdmin&&<button style={{...secondary,padding:"6px 9px",color:"#9b2c2c"}} onClick={()=>void cancelTransfer(t)}>Cancel</button>}</div>:<small style={{color:"#777"}}>{t.confirmedByName||t.initiatedByName||"Recorded"}</small>}</td></tr>)}</tbody></table></div>}
      </section>

      <section id="finance-queue" className="finance-workspace" hidden={workspace!=="finance-queue"} style={{...panel,marginBottom:18,borderColor:"#dfcf98",scrollMarginTop:16}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap",marginBottom:12}}><div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 4px"}}>Payment Verification Queue</h2><p style={{margin:0,color:"#777",fontSize:12}}>Membership, business, matrimonial and manual payment proofs arrive here first. Pending items do not affect revenue or balance.</p></div><div style={{display:"flex",gap:7,flexWrap:"wrap"}}><input style={{...field,width:250}} placeholder="Search payer, sender, member no, reference..." value={paymentQuery} onChange={(e)=>{setSelectedPaymentId("");setPaymentQuery(e.target.value)}}/><select style={{...field,width:160}} value={paymentStatus} onChange={(e)=>{setSelectedPaymentId("");setPaymentStatus(e.target.value as PaymentSubmissionStatus)}}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></select><button style={secondary} onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></div></div>
        {selectedPayment?<div style={{border:"1px solid "+BORDER,borderRadius:12,padding:18,marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><small style={{color:"#65756a"}}>Verification / Payment details</small><h3 style={{margin:"4px 0",color:GREEN,fontSize:20}}>{selectedPayment.payerName}</h3><StatusPill status={selectedPayment.status}/></div><button style={secondary} type="button" onClick={()=>setSelectedPaymentId("")}><ArrowLeft size={15}/> Back to queue</button></div>
          <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:12,margin:"16px 0"}}>{[["Amount",money(selectedPayment.amount,selectedPayment.currency)],["Sender",selectedPayment.senderName],["Category",selectedPayment.category],["Reference",selectedPayment.transactionReference||"Not provided"],["Method",selectedPayment.paymentMethod||"Not recorded"],["Member number",selectedPayment.memberNo||"Not linked"],["Source",selectedPayment.sourceType.replace(/_/g," ")],["Submitted",shownDate(selectedPayment.submittedAt)],["Submitted by",selectedPayment.submittedByName||"Applicant"]].map(([k,v])=><div key={k} style={{background:BG,padding:12,borderRadius:8,overflowWrap:"anywhere"}}><small style={{color:"#65756a"}}>{k}</small><div style={{fontWeight:700,marginTop:5}}>{v}</div></div>)}</div>
          {selectedPayment.description&&<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{selectedPayment.description}</p>}
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}><button type="button" style={secondary} onClick={()=>void openDocument(selectedPayment.proofUrl)}><Eye size={15}/> Open payment proof</button>{(selectedPayment.supportingDocuments||[]).map((url,i)=><button key={i} type="button" style={secondary} onClick={()=>void openDocument(url)}>Supporting document {i+1}</button>)}{["admin","super_admin"].includes(String(role))&&selectedPayment.sourceType==="matrimonial"&&selectedPayment.sourceRecordId&&<a style={{...secondary,textDecoration:"none"}} href={"/admin/matrimonial/edit/"+encodeURIComponent(selectedPayment.sourceRecordId)}>Open source case</a>}{["admin","super_admin"].includes(String(role))&&selectedPayment.memberId&&<a style={{...secondary,textDecoration:"none"}} href="/admin/members">Member records</a>}</div>
          {selectedPayment.status==="pending"?<div style={{display:"grid",gap:10,maxWidth:540}}><Field title="Received into / held by"><select style={field} value={paymentCustodianIds[selectedPayment.id]||""} onChange={e=>setPaymentCustodianIds({...paymentCustodianIds,[selectedPayment.id]:e.target.value})}><option value="">{isSuperAdmin?"Select account (Super Admin override allowed)":"Select account (required)"}</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button disabled={reviewingId===selectedPayment.id||(!paymentCustodianIds[selectedPayment.id]&&!isSuperAdmin)} style={primary} onClick={()=>void reviewPayment(selectedPayment,"approve")}><CheckCircle2 size={15}/> Approve payment</button><button disabled={reviewingId===selectedPayment.id} style={{...secondary,color:"#9b2c2c"}} onClick={()=>void reviewPayment(selectedPayment,"reject")}><XCircle size={15}/> Reject payment</button></div></div>:<p>{selectedPayment.reviewNote||"Reviewed"} · {selectedPayment.reviewedByName||"Recorded reviewer"}</p>}
        </div>:<div style={{overflowX:"auto"}}><table className="payment-table" style={{width:"100%",borderCollapse:"collapse",fontSize:14}}><thead><tr style={{background:BG}}>{["Payer / reference","Source","Amount","Status","Action"].map(h=><th key={h} style={{padding:12,textAlign:"left",color:"#65756a",fontSize:12}}>{h}</th>)}</tr></thead><tbody>{payments.map(p=><tr key={p.id} style={{borderTop:"1px solid "+BORDER}}><td style={{padding:12}}><button type="button" style={{border:0,background:"transparent",color:GREEN,fontWeight:700,cursor:"pointer",textAlign:"left",padding:0,fontSize:14}} onClick={()=>setSelectedPaymentId(p.id)}>{p.payerName}</button><small style={{display:"block",color:"#65756a"}}>{p.transactionReference||p.memberNo||"No reference"}</small></td><td style={{padding:12}}>{p.sourceType.replace(/_/g," ")}<small style={{display:"block",color:"#65756a"}}>{shownDate(p.submittedAt)}</small></td><td style={{padding:12,fontWeight:700}}>{money(p.amount,p.currency)}</td><td style={{padding:12}}><StatusPill status={p.status}/></td><td style={{padding:12}}><button type="button" style={secondary} onClick={()=>setSelectedPaymentId(p.id)}>Review details</button></td></tr>)}{!payments.length&&<tr><td colSpan={5} style={{padding:36,textAlign:"center",color:"#65756a"}}>{loading?"Loading payment records…":"No payment submissions in this view."}</td></tr>}</tbody></table></div>}
      </section>

      <section id="finance-entry" className="finance-workspace" hidden={workspace!=="finance-entry"} style={{...panel,marginBottom:18,scrollMarginTop:16}}>
        {!editingId&&<div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16,padding:8,background:BG,borderRadius:10,border:`1px solid ${BORDER}`}}>
          <button type="button" style={{...primary,background:entryMode==="general"&&form.type==="revenue"?GREEN:"white",color:entryMode==="general"&&form.type==="revenue"?"white":GREEN,border:`1px solid ${GREEN}`}} onClick={()=>selectType("revenue")}>Money Received · Credit</button>
          <button type="button" style={{...primary,background:entryMode==="general"&&form.type==="expense"?"#9b2c2c":"white",color:entryMode==="general"&&form.type==="expense"?"white":"#9b2c2c",border:"1px solid #9b2c2c"}} onClick={()=>selectType("expense")}>Money Paid · Debit</button>
          {isSuperAdmin&&<button type="button" style={{...secondary,background:entryMode==="general"&&form.type==="adjustment"?"#fff4cf":"white"}} onClick={()=>selectType("adjustment")}>Adjustment</button>}
          <button type="button" aria-pressed={entryMode==="matrimonial"} style={entryMode==="matrimonial"?primary:secondary} onClick={()=>setEntryMode("matrimonial")}>Matrimonial case payment · Credit</button>
        </div>}
        {entryMode==="matrimonial"&&!editingId?<MatrimonialCashIntake onSaved={()=>{setPaymentStatus("pending");setPaymentQuery("");void load()}} onReview={()=>{setPaymentStatus("pending");setPaymentQuery("");openWorkspace("finance-queue");void load()}}/>:<>
        <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",flexWrap:"wrap"}}><div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 5px"}}>{editingId?"Super Admin Correction":form.type==="revenue"?"Credit Form · Money Received":"Debit Form · Money Paid"}</h2><p style={{fontSize:12,color:"#777",margin:"0 0 14px"}}>{form.type==="revenue"?"Use this form only for money received. Revenue stays Pending Verification until Finance approves the proof.":"Use this form only for money paid out. Debit entries require supporting proof/voucher before posting."}</p></div>{editingId&&<span style={{padding:"4px 9px",background:"#fff4cf",color:"#765b09",borderRadius:999,fontSize:11,fontWeight:800}}>Super Admin correction · audited</span>}</div>
        <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:12}}>
          {editingId&&<Field title="Transaction"><select disabled style={{...field,background:"#f5f5f5"}} value={form.type}><option value="revenue">Revenue / Receipt</option><option value="expense">Expense / Payment</option><option value="adjustment">Adjustment (+ / -)</option></select></Field>}
          {form.type==="adjustment"&&<Field title="Adjustment direction"><select disabled={!!editingId} style={field} value={form.direction} onChange={(e)=>setForm({...form,direction:e.target.value as any})}><option value="credit">Plus / Credit</option><option value="debit">Minus / Debit</option></select></Field>}
          <Field title="Search & link approved member (optional)"><div style={{position:"relative"}}><input style={field} placeholder="Type Atif, Khalid, member no..." value={memberQuery} onFocus={()=>setMemberSearchOpen(true)} onChange={(e)=>{setMemberQuery(e.target.value);setMemberSearchOpen(true);setForm(old=>({...old,memberId:""}));}}/>{selectedMember&&<div style={{marginTop:5,fontSize:10,color:GREEN,fontWeight:800}}>Linked: {selectedMember.fullName} · {selectedMember.memberNo} <button type="button" onClick={()=>{setForm({...form,memberId:""});setMemberQuery("");setMemberSearchOpen(true);}} style={{border:0,background:"transparent",color:"#9b2c2c",cursor:"pointer",fontSize:10}}>Clear</button></div>}{memberError&&<div role="alert" style={{marginTop:6,fontSize:11,color:"#9b2c2c"}}>{memberError} <button type="button" disabled={memberLoading} onClick={()=>void loadMembers()} style={secondary}>Retry</button></div>}{memberSearchOpen&&memberQuery.trim().length>=2&&memberLoading&&<div role="status" style={{fontSize:11,marginTop:5}}>Loading approved members…</div>}{memberSearchOpen&&memberQuery.trim().length>=2&&!memberLoading&&!memberError&&<div className="member-results" style={{position:"absolute",zIndex:30,left:0,right:0,top:46,background:"white",border:`1px solid ${BORDER}`,borderRadius:9,boxShadow:"0 12px 28px rgba(0,0,0,.14)",maxHeight:260,overflowY:"auto"}}><div style={{padding:"7px 10px",fontSize:10,color:"#777",background:BG,borderBottom:`1px solid ${BORDER}`}}>{visibleMembers.length} matching member{visibleMembers.length===1?"":"s"}. Tap a name to link.</div>{visibleMembers.map((m)=><button type="button" key={m.id} onClick={()=>selectMember(m.id)} style={{width:"100%",display:"block",textAlign:"left",padding:"9px 11px",border:0,borderBottom:`1px solid ${BORDER}`,background:m.id===form.memberId?"#eef7f1":"white",cursor:"pointer"}}><strong style={{display:"block",fontSize:12,color:"#26382d"}}>{m.fullName}</strong><span style={{fontSize:10,color:"#777"}}>{m.memberNo}{m.email?` · ${m.email}`:""}</span></button>)}{!visibleMembers.length&&<div style={{padding:14,fontSize:11,color:"#888"}}>No matching approved member.</div>}</div>}</div></Field>
          <Field title="Name / payer / payee"><input style={field} value={form.partyName} onChange={(e)=>setForm({...form,partyName:e.target.value})}/></Field>
          {form.type==="revenue"&&<Field title="Sender / account-holder name *"><input style={field} placeholder="Name shown on bank/e-wallet slip" value={form.paymentSenderName} onChange={(e)=>setForm({...form,paymentSenderName:e.target.value})}/></Field>}
          <Field title="Finance head / category"><div style={{display:"flex",gap:6}}><select style={field} value={form.category} onChange={(e)=>selectHead(e.target.value)}>{!visibleHeads.some(h=>h.name===form.category)&&form.category&&<option value={form.category}>{form.category}</option>}{visibleHeads.map((h)=><option key={h.id} value={h.name}>{h.name}{h.defaultAmount!=null?` · ${money(h.defaultAmount)}`:""}</option>)}</select><button type="button" style={{...secondary,padding:"8px 10px",whiteSpace:"nowrap"}} onClick={()=>setShowHeadForm(v=>!v)}><Plus size={13}/> Head</button></div></Field>
          <Field title="Amount"><input type="number" min="0" step="0.01" style={field} value={form.amount} onChange={(e)=>setForm({...form,amount:e.target.value})}/></Field>
          {form.type==="revenue"&&<Field title="Currency"><select style={field} value={form.currency} onChange={(e)=>setForm({...form,currency:e.target.value})}><option value="PKR">PKR</option><option value="USD">USD</option><option value="GBP">GBP</option><option value="EUR">EUR</option><option value="AED">AED</option><option value="SAR">SAR</option></select></Field>}
          {form.type!=="revenue"&&<Field title="Cash / C-in-book No."><input style={field} value={form.cashBookNo} onChange={(e)=>setForm({...form,cashBookNo:e.target.value})}/></Field>}
          <Field title="Payment method"><select style={field} value={form.paymentMethod} onChange={(e)=>setForm({...form,paymentMethod:e.target.value})}><option>Cash</option><option>Bank Transfer</option><option>Cheque</option><option>JazzCash</option><option>Easypaisa</option><option>Online</option><option>Other</option></select></Field>
          <Field title="Date"><input type="date" style={field} value={form.transactionDate} onChange={(e)=>setForm({...form,transactionDate:e.target.value})}/></Field>
          <Field title={(form.type==="expense"||form.direction==="debit"?"Paid from account / custodian":"Received into / held by")+(isSuperAdmin?" · Super Admin override allowed":" · Required")}><select style={field} value={form.custodianId} onChange={(e)=>setForm({...form,custodianId:e.target.value})}><option value="">{isSuperAdmin?"Unassigned (Super Admin override)":"Select account / custodian"}</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}{x.accountLabel?` · ${x.accountLabel}`:""}</option>)}</select></Field>
          {form.type!=="revenue"&&<Field title={form.type==="expense"||form.direction==="debit"?"Paid / authorized by":"Handled by"}><select style={field} value={form.handledByAssignmentId} onChange={(e)=>setForm({...form,handledByAssignmentId:e.target.value})}><option value="">Current logged-in finance/admin user</option>{officers.map((o)=><option key={o.id} value={o.id}>{o.name} · {o.role}{o.unit?` · ${o.unit}`:""}</option>)}</select></Field>}
          <Field title={form.type==="revenue"?"Bank / wallet transaction reference":"External reference"}><input style={field} value={form.externalReference} onChange={(e)=>setForm({...form,externalReference:e.target.value})}/></Field>
          <Field title={form.type==="expense"?"Expense proof / voucher *":"Payment proof / slip *"}><label style={{...field,display:"flex",alignItems:"center",justifyContent:"center",gap:7,cursor:"pointer",borderStyle:"dashed",color:form.proofUrl?GREEN:"#777",fontWeight:700}}>{form.proofUrl?<><FileCheck2 size={15}/> Proof uploaded</>:<><Upload size={15}/> {uploading?"Uploading...":"Upload image / PDF"}</>}<input type="file" accept="image/*,.pdf" style={{display:"none"}} onChange={handleProofUpload}/></label>{form.proofUrl&&<button type="button" onClick={()=>void openDocument(form.proofUrl)} style={{border:0,background:"transparent",color:GREEN,fontSize:10,cursor:"pointer",marginTop:4}}>View uploaded proof</button>}</Field>
        </div>
        {showHeadForm&&<div style={{background:BG,border:`1px solid ${BORDER}`,borderRadius:10,padding:12,marginTop:12}}><strong style={{color:GREEN,fontSize:12}}>Create reusable {form.type} head</strong><div className="finance-grid" style={{display:"grid",gridTemplateColumns:"1.2fr .7fr 1.5fr",gap:8,marginTop:8}}><input style={field} placeholder="New head name" value={newHead.name} onChange={(e)=>setNewHead({...newHead,name:e.target.value})}/><input style={field} type="number" min="0" placeholder="Default amount (optional)" value={newHead.defaultAmount} onChange={(e)=>setNewHead({...newHead,defaultAmount:e.target.value})}/><input style={field} placeholder="Head note / purpose" value={newHead.notes} onChange={(e)=>setNewHead({...newHead,notes:e.target.value})}/></div><div style={{display:"flex",gap:7,marginTop:8}}><button style={primary} onClick={()=>void saveHead()}><Save size={13}/> Save Head</button><button style={secondary} onClick={()=>setShowHeadForm(false)}>Cancel</button></div></div>}
        <div style={{marginTop:12}}><MultiImageUpload label="Supporting documents / additional proof (optional)" images={form.supportingDocuments} onChange={(images)=>setForm({...form,supportingDocuments:images})}/></div>
        <div style={{marginTop:12}}><Field title="Remarks / purpose"><textarea style={{...field,minHeight:72}} placeholder={form.category==="Contribution"?"Required: what is this contribution for?":"Details / verification context"} value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></Field></div>
        <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}><button disabled={saving||uploading||Boolean(editingId&&!isSuperAdmin)} style={{...primary,opacity:saving||uploading?.6:1}} onClick={()=>void saveTransaction()}><Save size={14}/> {editingId?"Save Audited Correction":form.type==="revenue"?"Submit for Verification":"Post & Lock Entry"}</button>{editingId&&<button style={secondary} onClick={resetForm}>Cancel Edit</button>}</div>
        </>}
      </section>

      <section id="finance-ledger" className="finance-workspace" hidden={workspace!=="finance-ledger"} style={{...panel,scrollMarginTop:16}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",marginBottom:12}}><div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:0}}>Ledger records</h2><small style={{color:"#888"}}>Official ledger: only verified/posted transactions affect these totals. Legacy/imported reference rows appear only in Super Admin “All Records”, never in current totals. Internal transfers are custody movements and are not income or expense.</small></div><div style={{display:"flex",gap:7,flexWrap:"wrap"}}><input style={{...field,width:260}} placeholder="Search name, head, receipt, member no..." value={ledgerQuery} onChange={(e)=>setLedgerQuery(e.target.value)}/><select style={{...field,width:145}} value={ledgerDirection} onChange={(e)=>setLedgerDirection(e.target.value as any)}><option value="all">Credit + Debit</option><option value="credit">Credit Only</option><option value="debit">Debit Only</option></select><select style={{...field,width:145}} value={ledgerType} onChange={(e)=>setLedgerType(e.target.value)}><option value="all">All Types</option><option value="revenue">Revenue</option><option value="expense">Expense</option><option value="adjustment">Adjustments</option></select><select style={{...field,width:165}} value={ledgerView} onChange={(e)=>setLedgerView(e.target.value as FinanceLedgerView)}><option value="active">Active Ledger</option><option value="archived">Archived Records</option>{isSuperAdmin&&<option value="all">All Records</option>}</select><button style={secondary} onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></div></div>
        <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:10,padding:"9px 10px",background:BG,borderRadius:9,border:`1px solid ${BORDER}`}}>
          <strong style={{color:GREEN,fontSize:11}}>{selectedLedgerRows.length} selected</strong>
          <button type="button" style={secondary} onClick={()=>exportLedgerCsv(selectedLedgerRows,`finance-selected-${new Date().toISOString().slice(0,10)}.csv`)} disabled={!selectedLedgerRows.length}><Download size={12}/> Export Selected CSV</button>
          <button type="button" style={secondary} onClick={()=>exportLedgerCsv(visibleLedger,`finance-ledger-${ledgerDirection}-${new Date().toISOString().slice(0,10)}.csv`)} disabled={!visibleLedger.length}><Download size={12}/> Export Visible CSV</button>
          {selectedLedgerRows.length>0&&<button type="button" style={secondary} onClick={()=>setSelectedLedgerIds([])}>Clear Selection</button>}
        </div>
        {loading?<div style={{padding:30,textAlign:"center",color:"#777"}}>Loading finance records...</div>:<div style={{overflowX:"auto"}}><table className="finance-table" style={{width:"100%",borderCollapse:"collapse",fontSize:12}}><thead><tr style={{background:BG}}><th style={{padding:10,textAlign:"center"}}><input type="checkbox" aria-label="Select all visible ledger rows" checked={visibleLedger.length>0&&visibleLedger.every((row)=>selectedLedgerIds.includes(row.id))} onChange={toggleAllVisibleLedger}/></th>{["S.No.","Date","Party / Sender","Head / Remarks","Receipt / Voucher","Cash Book","Credit","Debit","Account / Custodian","Received / Paid By","Proof / Action"].map(h=><th key={h} style={{padding:10,textAlign:"left",color:"#777",fontSize:10,textTransform:"uppercase"}}>{h}</th>)}</tr></thead><tbody>{visibleLedger.map((r)=><tr key={r.id} style={{borderTop:`1px solid ${BORDER}`,opacity:r.status==="void"?.6:1,background:selectedLedgerIds.includes(r.id)?"#f0f7f3":r.status==="void"?"#fafafa":"transparent"}}><td style={{padding:10,textAlign:"center"}}><input type="checkbox" aria-label={`Select ${r.partyName}`} checked={selectedLedgerIds.includes(r.id)} onChange={()=>toggleLedgerRow(r.id)}/></td><td style={{padding:10}}>{r.serialNo??"Legacy"}{r.status==="void"&&<small style={{display:"block",color:"#9b2c2c",fontWeight:800}}>ARCHIVED</small>}</td><td style={{padding:10}}>{shownDate(r.transactionDate)}</td><td style={{padding:10}}><strong>{r.partyName}</strong>{r.paymentSenderName&&r.paymentSenderName!==r.partyName&&<small style={{display:"block",color:"#777"}}>Sender: {r.paymentSenderName}</small>}{r.member?.memberNo&&<small style={{display:"block",color:"#999"}}>{r.member.memberNo}</small>}</td><td style={{padding:10}}><strong>{r.category}</strong>{r.description&&<small style={{display:"block",color:"#888",maxWidth:240}}>{r.description}</small>}</td><td style={{padding:10}}>{r.receiptNo||r.voucherNo||r.transactionNo}</td><td style={{padding:10}}>{r.cashBookNo||"-"}</td><td style={{padding:10,color:GREEN,fontWeight:800}}>{r.direction==="credit"?money(r.amount):"-"}</td><td style={{padding:10,color:"#b42318",fontWeight:800}}>{r.direction==="debit"?money(r.amount):"-"}</td><td style={{padding:10}}>{r.custodian?<><strong>{r.custodian.name}</strong>{r.custodian.accountLabel&&<small style={{display:"block",color:"#999"}}>{r.custodian.accountLabel}</small>}</>:<span style={{color:"#9a6700",fontWeight:800}}>Not allocated</span>}</td><td style={{padding:10}}><strong>{r.handledByName||r.issuedByName||"Legacy"}</strong><small style={{display:"block",color:"#999"}}>{r.handledByRole||r.issuedByRole?.replace(/_/g," ")||""}</small></td><td style={{padding:10}}><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{r.proofUrl&&<button style={secondary} onClick={()=>void openDocument(r.proofUrl!)}><Eye size={12}/> Proof</button>}{r.source==="ledger"&&<button style={secondary} onClick={()=>void downloadPdf(r)}><Download size={12}/> PDF</button>}{r.source==="ledger"&&<button style={secondary} onClick={()=>void openAudit(r)}><History size={12}/> Audit</button>}{r.source==="ledger"&&r.status!=="void"&&isSuperAdmin&&<button style={secondary} onClick={()=>editRow(r)}><Edit2 size={12}/> Edit</button>}{r.source==="ledger"&&r.status!=="void"&&isSuperAdmin&&<button style={{...secondary,color:"#9b2c2c",borderColor:"#e7b8b8"}} onClick={()=>void archiveRow(r)}><History size={12}/> Archive</button>}{r.source==="ledger"&&r.status==="void"&&isSuperAdmin&&<button style={secondary} onClick={()=>void restoreRow(r)}><RotateCcw size={12}/> Restore</button>}{r.source==="ledger"&&!isSuperAdmin&&<span style={{display:"inline-flex",alignItems:"center",gap:4,padding:"6px 8px",fontSize:10,color:"#6b756e",background:"#f2f5f3",borderRadius:6}}><Lock size={11}/> Locked</span>}</div></td></tr>)}{!visibleLedger.length&&<tr><td colSpan={12} style={{padding:30,textAlign:"center",color:"#888"}}>No ledger entries found in this view.</td></tr>}</tbody></table></div>}
      </section>
    </main>
    {auditFor&&<div style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,.55)",display:"grid",placeItems:"center",padding:16}}><div style={{width:"min(760px,96vw)",maxHeight:"88vh",overflow:"auto",background:"white",borderRadius:14,boxShadow:"0 24px 70px rgba(0,0,0,.25)"}}><div style={{padding:"16px 18px",borderBottom:`1px solid ${BORDER}`,display:"flex",justifyContent:"space-between",gap:10,alignItems:"center"}}><div><h3 style={{margin:0,color:GREEN,fontFamily:"Playfair Display,serif"}}>Audit History</h3><small style={{color:"#777"}}>{auditFor.receiptNo||auditFor.voucherNo||auditFor.transactionNo} · {auditFor.partyName}</small></div><button style={{border:0,background:"transparent",cursor:"pointer",color:"#777"}} onClick={()=>{setAuditFor(null);setAuditRows([]);}}><X size={20}/></button></div><div style={{padding:18}}>{auditLoading?<div style={{padding:20,textAlign:"center",color:"#777"}}>Loading audit history...</div>:auditRows.length?<div style={{display:"grid",gap:9}}>{auditRows.map((a)=><div key={a.id} style={{border:`1px solid ${BORDER}`,borderRadius:9,padding:"10px 12px"}}><div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong style={{color:GREEN,textTransform:"capitalize"}}>{a.action.replace(/_/g," ")}</strong><span style={{fontSize:10,color:"#888"}}>{new Date(a.createdAt).toLocaleString("en-GB")}</span></div><div style={{fontSize:11,color:"#666",marginTop:4}}>By: {a.actorName||"System / Admin"}</div></div>)}</div>:<div style={{padding:20,textAlign:"center",color:"#888"}}>No audit events found.</div>}</div></div></div>}
  </div>;
}

function StatusPill({status}:{status:string}) {
  const good=status==="approved", bad=status==="rejected";
  return <span style={{display:"inline-block",padding:"4px 8px",borderRadius:999,fontSize:10,fontWeight:800,textTransform:"capitalize",background:good?"#dcfce7":bad?"#fee2e2":"#fef3c7",color:good?"#166534":bad?"#991b1b":"#854d0e"}}>{status}</span>;
}
function FinanceMetric({title,value,icon:Icon,description,href,onOpen}:{title:string;value:string|null;icon:any;description:string;href:string;onOpen:()=>void}){return <a href={href} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onOpen()}}} style={{...panel,display:"block",textDecoration:"none",color:GREEN,minWidth:0}}><Icon size={21} color={GOLD}/><p style={{margin:"10px 0 5px",fontSize:14,color:"#65756a"}}>{title}</p><strong style={{fontSize:27,display:"block",overflowWrap:"anywhere"}}>{value??"Unavailable"}</strong><div style={{marginTop:10,fontSize:13}}>{description} →</div></a>}
