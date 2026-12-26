import { AREAS, areaOf, WaitingWork, type Area } from "../components/admin/finance/WaitingWork";
import { rupeesOf, type DollarRate } from "../components/DollarFee";
import { openDocument } from "../lib/openDocument";
import { MatrimonialCashIntake } from "../components/admin/MatrimonialCashIntake";

import { apiClient } from "../lib/apiClient";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, CircleDollarSign, Download, Eye, FileCheck2, Landmark, Plus, ReceiptText, RefreshCw, Save, ShieldCheck, Upload, WalletCards, X, XCircle } from "lucide-react";
import { useAdmin } from "../context/AdminContext";
import { smartSearchSort } from "../lib/searchUtils";
import { uploadFile } from "../lib/upload";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import {
  cancelFinanceInternalTransfer, confirmFinanceInternalTransfer, createFinanceCustodian, createFinanceHead,
  createFinanceInternalTransfer, createFinanceTransaction, createPaymentSubmission, fetchFinanceAudit, changeFinanceCustodian,
  fetchFinanceCustodians, fetchFinanceCustodySummary, fetchFinanceHeads, fetchFinanceInternalTransfers,
  fetchFinanceMembers, fetchFinanceOfficers, fetchFinanceSummary, fetchPaymentSubmissions,
  financeReceiptUrl, FinanceAuditRow, FinanceCustodian, FinanceCustodySummary, FinanceHead, FinanceInternalTransfer,
  FinanceLedgerRow, FinanceMember, FinanceOfficer, FinanceSummary, PaymentSubmission,
  PaymentSubmissionStatus, restoreFinanceTransaction, reviewPaymentSubmission, updateFinanceTransaction,
  voidFinanceTransaction,
} from "../lib/financeStore";
import { PendingFeeWaivers } from "../components/admin/FeeWaiverPanel";
import * as Dialog from "@radix-ui/react-dialog";
import { AuditList, C, FINANCE_CSS, LedgerRow, Notice, Overview, returnFocus, rupees } from "../components/admin/finance/shared";
import { FinanceOverviewPanel } from "../components/admin/finance/FinanceOverviewPanel";
import { FinanceLedgerPanel } from "../components/admin/finance/FinanceLedgerPanel";
import { FinanceReportsPanel } from "../components/admin/finance/FinanceReportsPanel";
import { FeesPanel } from "../components/admin/fees/FeesPanel";
import { findFee } from "../../../backend/lib/membershipFees";
import { fetchSiteSettings, getSiteSettings } from "../lib/settingsStore";
import { FinanceAuditPanel, FinanceReconciliationPanel } from "../components/admin/finance/FinanceControlPanels";

const GREEN = C.green;
const GOLD = C.gold;
const BG = C.bg;
const BORDER = C.line;
const panel: React.CSSProperties = { background: "#fff", border: `1px solid ${BORDER}`, borderRadius: 14, boxShadow: "0 8px 30px rgba(25,61,41,.06)", padding: 20 };
const field: React.CSSProperties = { width: "100%", minHeight: 42, border: `1px solid ${BORDER}`, borderRadius: 8, padding: "9px 11px", fontSize:14, color: "#333", background: "#fff", boxSizing: "border-box" };
const label: React.CSSProperties = { display: "block", color: GREEN, fontSize: 14, fontWeight: 800, marginBottom: 6 };
const primary: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, background: GREEN, color: "white", border: 0, borderRadius: 8, padding: "10px 14px", fontSize: 14, fontWeight: 800, cursor: "pointer" };
const secondary: React.CSSProperties = { ...primary, background: "white", color: GREEN, border: `1px solid rgba(21,90,53,.28)` };

function money(value: number, currency = "PKR") {
  if (currency && currency.toUpperCase() !== "PKR") return `${currency.toUpperCase()} ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
  return rupees(Number(value || 0));
}
function dateOnly(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toISOString().slice(0, 10); }
function shownDate(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-GB"); }
function Field({ title, children }: { title: string; children: React.ReactNode }) { return <div><label style={label}>{title}</label>{children}</div>; }

const blankForm = () => ({
  type: "revenue" as "revenue" | "expense" | "adjustment",
  direction: "credit" as "credit" | "debit",
  memberId: "", partyName: "", paymentSenderName: "", category: "Annual Membership Fee", amount: String(findFee(getSiteSettings().membershipTiers || [], "ordinary")?.amount ?? ""), currency: "PKR", paymentMethod: "Bank Transfer",
  cashBookNo: "", externalReference: "", description: "", transactionDate: new Date().toISOString().slice(0, 10), handledByAssignmentId: "", custodianId: "",
  proofUrl: "", supportingDocuments: [] as string[],
});

// The order of the work: what waits, approve it, see it in the books, then everything else.
const NAV = [
  ["1. Waiting", "باقی کام", [["finance-overview", "What is waiting", "کیا باقی ہے"]]],
  ["2. Approve", "منظوری", [["finance-queue", "Payment approval", "ادائیگی کی منظوری"], ["finance-fees", "Fees", "فیس مقرر کریں"]]],
  ["3. Books", "کھاتے", [["finance-entry", "New receipt or voucher", "نئی رسید یا واؤچر"], ["finance-income", "Money received", "تمام وصولیاں"], ["finance-expenses", "Money paid", "تمام اخراجات"], ["finance-ledger", "Full ledger", "مکمل لیجر"]]],
  ["4. More", "دیگر", [["finance-accounts", "Bank and cash accounts", "بینک اور کیش اکاؤنٹس"], ["finance-reports", "Reports and charts", "رپورٹس اور گراف"], ["finance-reconciliation", "Match bank and cash", "بینک اور کیش ملائیں"], ["finance-audit", "List of changes", "تبدیلیوں کا ریکارڈ"]]],
] as const;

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
  return <section className="fin" style={panel} aria-label="Totals for a chosen period">
    <h3>Total for any dates</h3>
    <div className="fin-filters" style={{ maxWidth: 620, marginTop: 12 }}>
      <label className="fin-field">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="fin-field">To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <button type="button" className="fin-btn" onClick={() => { setFrom(""); setTo(""); }}>All dates</button>
    </div>
    <div aria-live="polite" style={{ marginTop: 14 }}>
      {invalid ? "Choose an end date on or after the start." : failed ? "Could not load the selected period."
        : !totals ? "Loading posted entries…" : !totals.count ? "No posted entries in this period." : <>
          {(["credits", "debits"] as const).map(key => <div key={key}>
            {key === "credits" ? "Receipts" : "Payments"} · {money(totals[key])}
            <div style={{ margin: "5px 0 12px", height: 10, borderRadius: 5, background: key === "credits" ? C.positive : C.negative,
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
  const sections=["finance-overview","finance-accounts","finance-queue","finance-fees","finance-entry","finance-income","finance-expenses","finance-ledger","finance-reports","finance-reconciliation","finance-audit"];
  const requestedSection=()=>{const hash=window.location.hash.slice(1);return hash==="matrimonial-intake"||(new URLSearchParams(window.location.search).has("matrimonialCaseId")&&!hash)?"finance-entry":sections.includes(hash)?hash:"finance-overview"};
  const [workspace,setWorkspace]=useState(requestedSection);
  const [entryMode,setEntryMode]=useState<"general"|"matrimonial">(()=>new URLSearchParams(window.location.search).has("matrimonialCaseId")||window.location.hash==="#matrimonial-intake"?"matrimonial":"general");
  useEffect(()=>{const change=()=>{setWorkspace(requestedSection());if(window.location.hash==="#matrimonial-intake")setEntryMode("matrimonial")};window.addEventListener("hashchange",change);return()=>window.removeEventListener("hashchange",change)},[]);
  function openWorkspace(next:string){setWorkspace(next);window.history.replaceState(null,"",window.location.pathname+window.location.search+"#"+next);window.scrollTo({top:0,behavior:"smooth"});}
  // On a phone the menu is one scrolling row; keep the open section in sight.
  useEffect(()=>{document.querySelector(".finance-nav [aria-current=page]")?.scrollIntoView({block:"nearest",inline:"center"})},[workspace]);
  const [singleOffice,setSingleOffice]=useState(false);
  useEffect(()=>{let live=true;setSingleOffice(false);if(isSuperAdmin)apiClient<{enabled:boolean}>("/finance/payment-submissions?view=single_super_admin_mode",{cache:"no-store"}).then(v=>{if(live)setSingleOffice(v.enabled===true)}).catch(()=>{});return()=>{live=false}},[isSuperAdmin]);
  const canConfirmInternalTransfer = ["super_admin", "finance_secretary", "assistant_finance_secretary"].includes(String(role));
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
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
  const selectedPayment=payments.find(row=>row.id===selectedPaymentId);
  const selectedAccount=custodySummary.rows.find(row=>row.id===selectedAccountId);
  const editingAccount=custodians.find(row=>row.id===selectedAccountId);
  const workspaceTitle:Record<string,string>={"finance-overview":"What is waiting","finance-accounts":"Bank and cash accounts","finance-queue":"Payment approval","finance-fees":"Fees","finance-entry":entryMode==="matrimonial"?"Matrimonial payment":"New receipt or voucher","finance-income":"Money received","finance-expenses":"Money paid","finance-ledger":"Full ledger","finance-reports":"Reports and charts","finance-reconciliation":"Match bank and cash","finance-audit":"List of changes"};
  const inLedger=["finance-ledger","finance-income","finance-expenses"].includes(workspace);
  function drillLedger(direction:"all"|"credit"|"debit"){openWorkspace(direction==="credit"?"finance-income":direction==="debit"?"finance-expenses":"finance-ledger");}
  const [paymentArea,setPaymentArea]=useState<Area|"all">("all");
  const shownPayments=paymentArea==="all"?payments:payments.filter(p=>areaOf(p)===paymentArea);
  function openPending(area:Area|"all"="all"){setPaymentArea(area);setPaymentQuery("");setPaymentStatus("pending");setSelectedPaymentId("");openWorkspace("finance-queue");}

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

  async function load() {
    if (!isAdmin) return;
    setLoading(true); setError("");
    void fetchSiteSettings();
    const directory = loadMembers();
    setRefreshKey((n) => n + 1);
    // Separate from the records below, so a dashboard problem never blocks receipts or approvals.
    const dashboard = apiClient<Overview>("/finance/overview", { cache: "no-store" }).then((d) => { setOverview(d); setOverviewError(""); }).catch((e) => { setOverview(null); setOverviewError(e?.message || "The dashboard could not be loaded."); });
    try {
      const [h, o, s, queue, custodianRows, custody, transferRows] = await Promise.all([
        fetchFinanceHeads(), fetchFinanceOfficers(), fetchFinanceSummary(), fetchPaymentSubmissions(paymentStatus, paymentQuery),
        fetchFinanceCustodians(), fetchFinanceCustodySummary(), fetchFinanceInternalTransfers(),
      ]);
      setHeads(h); setOfficers(o); setSummary(s); setPayments(queue);
      setCustodians(custodianRows); setCustodySummary(custody); setTransfers(transferRows);
    } catch (e: any) { setError(e?.message || "Finance records could not be loaded."); }
    finally { await Promise.all([directory, dashboard]); setLoading(false); }
  }

  useEffect(() => { void load(); return () => { memberRequest.current++; }; }, [isAdmin]);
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
    // GOV-04: head and amount come from the approved fee of the member's category, never typed here.
    const fee = form.type === "revenue" && m ? findFee(getSiteSettings().membershipTiers || [], m.membershipType) : undefined;
    if (fee?.amount && fee.currency === "PKR") { category = fee.incomeHead; amount = String(fee.amount); }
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
        if(form.memberId&&form.type==="revenue"&&(form.category==="Patron Membership Fee"||(getSiteSettings().membershipTiers||[]).some(t=>t.incomeHead===form.category))){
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
        // The rate of the day on which the person paid. The officer still compares it with the slip.
        const paidOn = new Date(new Date(row.submittedAt).getTime() + 5 * 3600000).toISOString().slice(0, 10);
        const usd = String(row.currency).toUpperCase() === "USD" ? await apiClient<{ rate: DollarRate | null }>("/dollar-rate?day=" + paidOn, { cache: "no-store" }).then((r) => r.rate).catch(() => null) : null;
        const raw = prompt(`The fee is ${row.currency} ${row.amount}.${usd ? ` On ${usd.day} one dollar was Rs. ${usd.rate}, so it is Rs. ${rupeesOf(Number(row.amount), usd.rate).toLocaleString("en-US")}.` : ""} Write the rupees that you see on the slip:`, usd ? String(rupeesOf(Number(row.amount), usd.rate)) : "");
        if (!raw) return;
        ledgerAmount = Number(raw.replace(/,/g, ""));
        if (!Number.isFinite(ledgerAmount) || ledgerAmount <= 0) throw new Error("Write the amount in rupees.");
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
      setSelectedAccountId("");setAccountReason("");setAccountAction(action==="archive"?"archive":"list");await load();flash("Account record updated.");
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
      await load();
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
      await load();
      setAccountAction("history");flash("Internal transfer recorded as Pending. It has not changed Anjuman's total funds.");
    } catch (e: any) { setError(e?.message || "Could not create internal transfer."); }
    finally { setSaving(false); }
  }

  async function confirmTransfer(row: FinanceInternalTransfer) {
    try {
      await confirmFinanceInternalTransfer(row.id);
      await load();
      flash("Internal transfer confirmed. Custodian balances moved, but total Anjuman funds stayed unchanged.");
    } catch (e: any) { setError(e?.message || "Could not confirm transfer."); }
  }

  async function cancelTransfer(row: FinanceInternalTransfer) {
    if (!isSuperAdmin) return;
    const reason = prompt("Reason for cancelling this pending transfer?");
    if (!reason || reason.trim().length < 3) return;
    try {
      await cancelFinanceInternalTransfer(row.id, reason.trim());
      await load();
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
    <style>{FINANCE_CSS + `.finance-workspace[hidden]{display:none!important}
.finance-layout{display:grid;grid-template-columns:250px minmax(0,1fr);gap:24px;max-width:1560px;margin:0 auto;padding:24px 28px 60px}
.finance-nav{display:grid;gap:3px;align-content:start;position:sticky;top:16px}
.finance-nav button,.finance-nav a{display:block;width:100%;min-height:52px;text-align:left;border:0;border-radius:9px;padding:7px 13px;background:none;color:${C.text};font:700 15px/1.3 Lato,Arial,sans-serif;cursor:pointer;text-decoration:none}
.finance-group{display:grid;gap:2px;padding-bottom:10px;margin-bottom:8px;border-bottom:1px solid ${C.line}}.finance-group p{margin:0;padding:4px 13px;color:#8a5f10;font:700 15px/1.4 Lato,Arial,sans-serif}.finance-nav .finance-group p span{display:inline;color:inherit;font-size:15px}
.finance-nav span{display:block;font:400 14px/1.7 "Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif;color:${C.muted};direction:rtl;text-align:left}
.finance-nav button:hover,.finance-nav a:hover{background:#E8EFEA}
.finance-nav [aria-current=page]{background:${C.green};color:#fff}.finance-nav [aria-current=page] span{color:#DCE9E1}
.finance-nav :focus-visible,.finance-header :focus-visible{outline:3px solid ${C.gold};outline-offset:2px}
.finance-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
@media(max-width:1250px){.finance-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:1000px){.finance-layout{grid-template-columns:minmax(0,1fr);padding:14px 14px 50px;gap:14px}.finance-group{display:contents}.finance-group p{display:none}.finance-nav{position:static;display:flex;overflow-x:auto;gap:6px;padding:4px 4px 10px}.finance-nav button,.finance-nav a{width:auto;flex:none;border:1px solid ${C.line};background:#fff}.finance-grid{grid-template-columns:1fr!important}.finance-header{padding:16px!important}.member-results{position:static!important;max-height:260px!important}.payment-table{min-width:620px}}
@media(max-width:520px){.finance-cards{gap:10px}}`}</style>
    <header className="finance-header" style={{background:GREEN,color:"white",borderBottom:`3px solid ${GOLD}`,padding:"20px 28px",display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><div><h1 style={{fontFamily:"Playfair Display,Georgia,serif",fontSize:28,margin:0,color:"white"}}>Central Finance Control</h1><p style={{margin:"5px 0 0",fontSize:15}}>Anjuman-e-Araian Faisalabad · Finance & Accounts Management</p></div><div className="finance-actions" style={{display:"flex",gap:8,flexWrap:"wrap"}}><button style={{...secondary,background:"transparent",color:"white",borderColor:"rgba(255,255,255,.5)"}} onClick={()=>location.assign("/admin/operations")}><ArrowLeft size={14}/> Governance</button><button style={{...secondary,background:"transparent",color:"white",borderColor:"rgba(255,255,255,.5)"}} onClick={()=>location.assign("/admin")}><ArrowLeft size={14}/> Main Admin</button></div></header>
    <div className="finance-layout">
      <nav className="finance-nav" aria-label="Finance sections">{NAV.map(([group,ur,list])=><div key={group} role="group" aria-label={group} className="finance-group"><p>{group} <span lang="ur">{ur}</span></p>{list.map(([id,title,urdu])=><button key={id} type="button" aria-current={workspace===id?"page":undefined} onClick={()=>openWorkspace(id)}>{title}{id==="finance-queue"&&overview&&overview.pending.count>0?` (${overview.pending.count})`:""}<span lang="ur">{urdu}</span></button>)}</div>)}{isSuperAdmin&&<a href="/admin/settings#matrimonial-rate-list">Finance settings<span lang="ur">فیس اور ریٹ</span></a>}</nav>
      <main className="finance-main" style={{minWidth:0}}>
      {["finance-overview","finance-queue"].includes(workspace)&&<PendingFeeWaivers role={String(role||"")} />}
      <div aria-label="Current workspace" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:16}}><div><h2 style={{margin:0,color:GREEN,fontSize:26,fontWeight:700}}>{workspaceTitle[workspace]}</h2>{isSuperAdmin&&<p role="status" style={{color:C.muted,fontSize:14,margin:"3px 0 0"}}>{singleOffice?"One Super Admin may review payments, with a written reason and proof.":"Payments need a separate Finance review."}</p>}</div><button type="button" disabled={loading} style={{...secondary,minHeight:44}} onClick={()=>void load()}><RefreshCw size={15}/> {loading?"Refreshing…":"Refresh records"}</button></div>
      {error&&<div role="alert" style={{padding:"11px 14px",borderRadius:9,background:"#fee2e2",color:"#991b1b",marginBottom:14,fontSize:14,fontWeight:700}}>{error}</div>}
      {success&&<div role="status" style={{padding:"11px 14px",borderRadius:9,background:"#dcfce7",color:"#166534",marginBottom:14,fontSize:14,fontWeight:700}}>{success}</div>}
      <div id="finance-overview" className="finance-workspace" hidden={workspace!=="finance-overview"} style={{scrollMarginTop:16}}>
      {overview&&<WaitingWork rows={overview.waiting} onSlips={openPending} onUnpaid={(area)=>{if(area==="matrimonial"){setEntryMode("matrimonial");openWorkspace("finance-entry")}else location.assign(area==="business"?"/admin/businesses":"/admin/members")}}/>}
      <div className="finance-cards">
        <FinanceMetric title="Total receipts (+)" value={summary?rupees(summary.credits):null} icon={CircleDollarSign} description="Open receipts" href="#finance-income" onOpen={()=>drillLedger("credit")}/>
        <FinanceMetric title="Total payments (−)" value={summary?rupees(summary.debits):null} icon={ReceiptText} description="Open payments" href="#finance-expenses" onOpen={()=>drillLedger("debit")}/>
        <FinanceMetric title="Available balance" value={summary?rupees(summary.balance):null} icon={Landmark} description="Open accounts" href="#finance-accounts" onOpen={()=>openWorkspace("finance-accounts")}/>
        <FinanceMetric title="Pending verification" value={overview?rupees(overview.pending.rupees):summary?.pendingPayments==null?null:String(summary.pendingPayments)} icon={WalletCards} description={overview?`${overview.pending.count} waiting, not in the balance${overview.pending.otherCurrency?`. ${overview.pending.otherCurrency} in other currency`:""}`:"Not in the balance"} href="#finance-queue" onOpen={()=>openPending()}/>
      </div>
      <div className="fin fin-stack" style={{marginBottom:16}}>
        <div className="fin-row" style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="fin-btn fin-main" onClick={()=>{selectType("revenue");openWorkspace("finance-entry")}}><Plus size={17}/>New receipt</button><button type="button" className="fin-btn" onClick={()=>{selectType("expense");openWorkspace("finance-entry")}}><Plus size={17}/>New voucher</button><button type="button" className="fin-btn" onClick={()=>openWorkspace("finance-reports")}><Download size={17}/>Reports</button></div>
        {overviewError?<Notice kind="error">{overviewError} Use Refresh records to try again.</Notice>:!overview&&<p className="fin-card fin-empty" role="status">Loading…</p>}
      </div>
      </div>
      <section id="finance-accounts" className="finance-workspace" hidden={workspace!=="finance-accounts"} style={{...panel,marginBottom:18,borderColor:"#cfded4",scrollMarginTop:16}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap",marginBottom:12}}>
          <div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 4px"}}>Funds by Account / Custodian</h2><p style={{margin:0,color:"#44574E",fontSize:14}}>This is the official custody view. Internal transfers move money between holders/accounts only and never change Anjuman's total funds.</p></div>
          <div style={{fontSize:14,color:custodySummary.total===summary?.balance?GREEN:"#9a6700",fontWeight:800}}>Custody total: {money(custodySummary.total)} · Ledger balance: {summary ? money(summary.balance) : "Unavailable"}</div>
        </div>
        <nav aria-label="Account actions" style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>{([["list","Accounts list"],["create","Add account"],["transfer","New transfer"],["history","Transfer history"],["archive","Archived accounts"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={accountAction===id} style={accountAction===id?primary:secondary} onClick={()=>{setAccountAction(id);setSelectedAccountId("")}}>{label}</button>)}</nav>
        {accountAction==="list"&&<><div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:12,marginBottom:12}}>
          {custodySummary.rows.filter(row=>row.isActive).map((row)=><div key={row.id} style={{border:`1px solid ${BORDER}`,borderRadius:10,padding:12,background:BG}}><strong style={{color:GREEN,fontSize:14}}>{row.name}</strong><small style={{display:"block",color:"#44574E",marginTop:2}}>{row.accountLabel||row.kind.replace(/_/g," ")}</small><div style={{fontSize:23,fontWeight:800,color:"#26382d",marginTop:7}}>{money(row.balance)}</div><button type="button" style={{...secondary,marginTop:12}} onClick={()=>setSelectedAccountId(row.id)}>View account</button></div>)}
          {Math.abs(custodySummary.unassigned)>0.005&&<div style={{border:"1px solid #e9cc83",borderRadius:10,padding:12,background:"#fff9e9"}}><strong style={{color:"#8a6500",fontSize:14}}>Unassigned / needs allocation</strong><small style={{display:"block",color:"#8a6d22",marginTop:2}}>Verified ledger money not yet linked to a holder/account</small><div style={{fontSize:18,fontWeight:900,color:"#8a6500",marginTop:7}}>{money(custodySummary.unassigned)}</div></div>}
        </div>
        {selectedAccount&&<section style={{...panel,marginTop:12}}><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><h3 style={{margin:0,color:GREEN}}>{selectedAccount.name}</h3><button type="button" style={secondary} onClick={()=>setSelectedAccountId("")}>Close details</button></div><p>Account type: {selectedAccount.kind.replace(/_/g," ")} · {selectedAccount.isActive?"Active":"Inactive"}</p><p>Recorded label: {selectedAccount.accountLabel||"Not recorded"}</p><strong>{money(selectedAccount.balance)}</strong><div style={{marginTop:14}}><div style={{display:"flex",flexWrap:"wrap",gap:8}}><button type="button" style={secondary} onClick={()=>{setTransferForm(v=>({...v,fromCustodianId:selectedAccount.id}));setAccountAction("transfer")}}>Open transfer form</button>{isSuperAdmin&&editingAccount&&<><button type="button" style={secondary} onClick={()=>{setNewCustodian({name:editingAccount.name,kind:editingAccount.kind,accountLabel:editingAccount.accountLabel||""});setAccountReason("");setAccountAction("edit")}}>Edit account</button><button type="button" disabled={saving} style={secondary} onClick={()=>void changeAccount("archive",editingAccount)}>Archive account</button></>}</div></div></section>}</>}
        {accountAction==="archive"&&<section style={panel}><h3 style={{color:GREEN}}>Archived accounts</h3>{custodians.filter(x=>!x.isActive).length===0?<p>No archived accounts.</p>:custodians.filter(x=>!x.isActive).map(row=><div key={row.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,flexWrap:"wrap",padding:12,borderBottom:`1px solid ${BORDER}`}}><span>{row.name} · {row.accountLabel||row.kind}</span>{isSuperAdmin&&<button type="button" disabled={saving} style={secondary} onClick={()=>void changeAccount("restore",row)}>Restore</button>}</div>)}</section>}
        {accountAction==="edit"&&editingAccount&&isSuperAdmin&&<section style={{...panel,maxWidth:620}}><h3 style={{color:GREEN}}>Edit account details</h3><div style={{display:"grid",gap:10}}><Field title="Account name"><input style={field} value={newCustodian.name} onChange={x=>setNewCustodian(v=>({...v,name:x.target.value}))}/></Field><Field title="Account type"><select style={field} value={newCustodian.kind} onChange={x=>setNewCustodian(v=>({...v,kind:x.target.value as FinanceCustodian["kind"]}))}>{["person","organization_account","cash","wallet","other"].map(k=><option key={k} value={k}>{k.replace(/_/g," ")}</option>)}</select></Field><Field title="Account label (not credentials)"><input style={field} value={newCustodian.accountLabel} onChange={x=>setNewCustodian(v=>({...v,accountLabel:x.target.value}))}/></Field><Field title="Official reason"><textarea style={field} value={accountReason} onChange={x=>setAccountReason(x.target.value)}/></Field><div style={{display:"flex",gap:8}}><button type="button" disabled={saving} style={primary} onClick={()=>void changeAccount("edit",editingAccount)}>Save account details</button><button type="button" style={secondary} onClick={()=>setAccountAction("list")}>Cancel</button></div></div></section>}
        {accountAction==="create"&&<div style={{background:BG,borderRadius:10,padding:16,border:`1px solid ${BORDER}`,maxWidth:620}}>
            <strong style={{color:GREEN,fontSize:14}}>Add account / custodian</strong>
            <div style={{display:"grid",gap:7,marginTop:8}}><input style={field} placeholder="e.g. Finance Secretary / Bank Account" value={newCustodian.name} onChange={(e)=>setNewCustodian({...newCustodian,name:e.target.value})}/><select style={field} value={newCustodian.kind} onChange={(e)=>setNewCustodian({...newCustodian,kind:e.target.value as any})}><option value="person">Person / Custodian</option><option value="organization_account">Organization Bank Account</option><option value="cash">Cash in Hand</option><option value="wallet">Wallet</option><option value="other">Other</option></select><input style={field} placeholder="Account label / last digits (optional)" value={newCustodian.accountLabel} onChange={(e)=>setNewCustodian({...newCustodian,accountLabel:e.target.value})}/><button style={primary} onClick={()=>void saveCustodian()}><Plus size={13}/> Save Custodian</button></div>
          </div>}
          {accountAction==="transfer"&&<div style={{background:BG,borderRadius:10,padding:16,border:`1px solid ${BORDER}`}}>
            <strong style={{color:GREEN,fontSize:14}}>Internal Transfer / Handover</strong>
            <div style={{color:"#44574E",fontSize:14,marginTop:3}}>Example: Atif → Finance Secretary. This changes custody only, not revenue, expense or total balance.</div>
            <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:7,marginTop:8}}><select style={field} value={transferForm.fromCustodianId} onChange={(e)=>setTransferForm({...transferForm,fromCustodianId:e.target.value})}><option value="">From account / custodian</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><select style={field} value={transferForm.toCustodianId} onChange={(e)=>setTransferForm({...transferForm,toCustodianId:e.target.value})}><option value="">To account / custodian</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><input style={field} type="number" min="0" placeholder="Amount" value={transferForm.amount} onChange={(e)=>setTransferForm({...transferForm,amount:e.target.value})}/><select style={field} value={transferForm.paymentMethod} onChange={(e)=>setTransferForm({...transferForm,paymentMethod:e.target.value})}><option>Bank Transfer</option><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Cheque</option><option>Other</option></select><input style={field} placeholder="Transfer reference" value={transferForm.externalReference} onChange={(e)=>setTransferForm({...transferForm,externalReference:e.target.value})}/><input style={field} placeholder="Remarks / handover details" value={transferForm.remarks} onChange={(e)=>setTransferForm({...transferForm,remarks:e.target.value})}/></div>
            <button disabled={saving} style={{...primary,marginTop:8}} onClick={()=>void saveInternalTransfer()}><WalletCards size={13}/> Record Internal Transfer</button>
          </div>}
        {accountAction==="history"&&!transfers.length&&<p style={{padding:16,color:"#44574E"}}>No transfer records in this view.</p>}
        {accountAction==="history"&&transfers.length>0&&<div style={{overflowX:"auto",marginTop:12}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:14}}><thead><tr style={{background:BG}}>{["Transfer","Date","From","To","Amount","Status","Action"].map(h=><th key={h} style={{padding:8,textAlign:"left",color:"#44574E"}}>{h}</th>)}</tr></thead><tbody>{transfers.slice(0,12).map(t=><tr key={t.id} style={{borderTop:`1px solid ${BORDER}`}}><td style={{padding:8}}>{t.transferNo}</td><td style={{padding:8}}>{shownDate(t.transferDate)}</td><td style={{padding:8,fontWeight:800}}>{t.fromCustodian.name}</td><td style={{padding:8,fontWeight:800}}>{t.toCustodian.name}</td><td style={{padding:8,color:GREEN,fontWeight:900}}>{money(t.amount)}</td><td style={{padding:8}}><StatusPill status={t.status}/></td><td style={{padding:8}}>{t.status==="pending"?<div style={{display:"flex",gap:5}}>{canConfirmInternalTransfer?<button style={{...primary,padding:"6px 9px"}} onClick={()=>void confirmTransfer(t)}><CheckCircle2 size={11}/> Confirm Received</button>:<small style={{color:"#8a6500"}}>Awaiting Finance Secretary confirmation</small>}{isSuperAdmin&&<button style={{...secondary,padding:"6px 9px",color:"#9b2c2c"}} onClick={()=>void cancelTransfer(t)}>Cancel</button>}</div>:<small style={{color:"#44574E"}}>{t.confirmedByName||t.initiatedByName||"Recorded"}</small>}</td></tr>)}</tbody></table></div>}
      </section>

      <section id="finance-queue" className="finance-workspace" hidden={workspace!=="finance-queue"} style={{...panel,marginBottom:18,borderColor:"#dfcf98",scrollMarginTop:16}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,flexWrap:"wrap",marginBottom:12}}><div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 4px"}}>Payment slips · ادائیگی کی رسیدیں</h2><p style={{margin:0,color:"#44574E",fontSize:14}}>Membership, business, matrimonial and manual payment proofs arrive here first. Pending items do not affect revenue or balance.</p></div><div style={{display:"flex",gap:7,flexWrap:"wrap"}}><input style={{...field,width:250}} placeholder="Search payer, sender, member no, reference..." value={paymentQuery} onChange={(e)=>{setSelectedPaymentId("");setPaymentQuery(e.target.value)}}/><select style={{...field,width:160}} value={paymentStatus} onChange={(e)=>{setSelectedPaymentId("");setPaymentStatus(e.target.value as PaymentSubmissionStatus)}}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All</option></select><button style={secondary} onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></div></div>
        {!selectedPayment&&<div role="group" aria-label="Part of the Anjuman" style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:14}}>{(["all","matrimonial","business","membership","overseas","other"] as const).map(key=>{const n=key==="all"?payments.length:payments.filter(p=>areaOf(p)===key).length;return <button key={key} type="button" aria-pressed={paymentArea===key} style={paymentArea===key?primary:secondary} onClick={()=>setPaymentArea(key)}>{key==="all"?"All · سب":`${AREAS[key].name} · ${AREAS[key].ur}`} ({n})</button>})}</div>}
        {selectedPayment?<div style={{border:"1px solid "+BORDER,borderRadius:12,padding:18,marginBottom:14}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",alignItems:"center"}}><div><small style={{color:"#44574E"}}>Verification / Payment details</small><h3 style={{margin:"4px 0",color:GREEN,fontSize:20}}>{selectedPayment.payerName}</h3><StatusPill status={selectedPayment.status}/></div><button style={secondary} type="button" onClick={()=>setSelectedPaymentId("")}><ArrowLeft size={15}/> Back to queue</button></div>
          <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:12,margin:"16px 0"}}>{[["Amount",money(selectedPayment.amount,selectedPayment.currency)],["Sender",selectedPayment.senderName],["Category",selectedPayment.category],["Reference",selectedPayment.transactionReference||"Not provided"],["Method",selectedPayment.paymentMethod||"Not recorded"],["Member number",selectedPayment.memberNo||"Not linked"],["Source",selectedPayment.sourceType.replace(/_/g," ")],["Submitted",shownDate(selectedPayment.submittedAt)],["Submitted by",selectedPayment.submittedByName||"Applicant"]].map(([k,v])=><div key={k} style={{background:BG,padding:12,borderRadius:8,overflowWrap:"anywhere"}}><small style={{color:"#44574E"}}>{k}</small><div style={{fontWeight:700,marginTop:5}}>{v}</div></div>)}</div>
          {selectedPayment.description&&<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{selectedPayment.description}</p>}
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}><button type="button" style={secondary} onClick={()=>void openDocument(selectedPayment.proofUrl)}><Eye size={15}/> Open payment proof</button>{(selectedPayment.supportingDocuments||[]).map((url,i)=><button key={i} type="button" style={secondary} onClick={()=>void openDocument(url)}>Supporting document {i+1}</button>)}{["admin","super_admin"].includes(String(role))&&selectedPayment.sourceType==="matrimonial"&&selectedPayment.sourceRecordId&&<a style={{...secondary,textDecoration:"none"}} href={"/admin/matrimonial/edit/"+encodeURIComponent(selectedPayment.sourceRecordId)}>Open source case</a>}{["admin","super_admin"].includes(String(role))&&selectedPayment.memberId&&<a style={{...secondary,textDecoration:"none"}} href="/admin/members">Member records</a>}</div>
          {selectedPayment.status==="pending"?<div style={{display:"grid",gap:10,maxWidth:540}}><Field title="Received into / held by"><select style={field} value={paymentCustodianIds[selectedPayment.id]||""} onChange={e=>setPaymentCustodianIds({...paymentCustodianIds,[selectedPayment.id]:e.target.value})}><option value="">{isSuperAdmin?"Select account (Super Admin override allowed)":"Select account (required)"}</option>{custodians.filter(x=>x.isActive).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button disabled={reviewingId===selectedPayment.id||(!paymentCustodianIds[selectedPayment.id]&&!isSuperAdmin)} style={primary} onClick={()=>void reviewPayment(selectedPayment,"approve")}><CheckCircle2 size={15}/> Approve payment</button><button disabled={reviewingId===selectedPayment.id} style={{...secondary,color:"#9b2c2c"}} onClick={()=>void reviewPayment(selectedPayment,"reject")}><XCircle size={15}/> Reject payment</button></div></div>:<p>{selectedPayment.reviewNote||"Reviewed"} · {selectedPayment.reviewedByName||"Recorded reviewer"}</p>}
        </div>:<div style={{overflowX:"auto"}}><table className="payment-table" style={{width:"100%",borderCollapse:"collapse",fontSize:14}}><thead><tr style={{background:BG}}>{["Payer / reference","Source","Amount","Status","Action"].map(h=><th key={h} style={{padding:12,textAlign:"left",color:"#44574E",fontSize:14}}>{h}</th>)}</tr></thead><tbody>{shownPayments.map(p=><tr key={p.id} style={{borderTop:"1px solid "+BORDER}}><td style={{padding:12}}><button type="button" style={{border:0,background:"transparent",color:GREEN,fontWeight:700,cursor:"pointer",textAlign:"left",padding:0,fontSize:14}} onClick={()=>setSelectedPaymentId(p.id)}>{p.payerName}</button><small style={{display:"block",color:"#44574E"}}>{p.transactionReference||p.memberNo||"No reference"}</small></td><td style={{padding:12}}>{p.sourceType.replace(/_/g," ")}<small style={{display:"block",color:"#44574E"}}>{shownDate(p.submittedAt)}</small></td><td style={{padding:12,fontWeight:700}}>{money(p.amount,p.currency)}</td><td style={{padding:12}}><StatusPill status={p.status}/></td><td style={{padding:12}}><button type="button" style={secondary} onClick={()=>setSelectedPaymentId(p.id)}>Review details</button></td></tr>)}{!shownPayments.length&&<tr><td colSpan={5} style={{padding:36,textAlign:"center",color:"#44574E"}}>{loading?"Loading payment records…":"No payment submissions in this view."}</td></tr>}</tbody></table></div>}
      </section>

      <section id="finance-entry" className="finance-workspace" hidden={workspace!=="finance-entry"} style={{...panel,marginBottom:18,scrollMarginTop:16}}>
        {!editingId&&<div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16,padding:8,background:BG,borderRadius:10,border:`1px solid ${BORDER}`}}>
          <button type="button" style={{...primary,background:entryMode==="general"&&form.type==="revenue"?GREEN:"white",color:entryMode==="general"&&form.type==="revenue"?"white":GREEN,border:`1px solid ${GREEN}`}} onClick={()=>selectType("revenue")}>Money Received · Credit</button>
          <button type="button" style={{...primary,background:entryMode==="general"&&form.type==="expense"?"#9b2c2c":"white",color:entryMode==="general"&&form.type==="expense"?"white":"#9b2c2c",border:"1px solid #9b2c2c"}} onClick={()=>selectType("expense")}>Money Paid · Debit</button>
          {isSuperAdmin&&<button type="button" style={{...secondary,background:entryMode==="general"&&form.type==="adjustment"?"#fff4cf":"white"}} onClick={()=>selectType("adjustment")}>Adjustment</button>}
          <button type="button" aria-pressed={entryMode==="matrimonial"} style={entryMode==="matrimonial"?primary:secondary} onClick={()=>setEntryMode("matrimonial")}>Matrimonial case payment · Credit</button>
        </div>}
        {entryMode==="matrimonial"&&!editingId?<MatrimonialCashIntake onSaved={()=>{setPaymentStatus("pending");setPaymentQuery("");void load()}} onReview={()=>{setPaymentStatus("pending");setPaymentQuery("");openWorkspace("finance-queue");void load()}}/>:<>
        <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"flex-start",flexWrap:"wrap"}}><div><h2 style={{color:GREEN,fontFamily:"Playfair Display,serif",margin:"0 0 5px"}}>{editingId?"Super Admin Correction":form.type==="revenue"?"Credit Form · Money Received":"Debit Form · Money Paid"}</h2><p style={{fontSize:14,color:"#44574E",margin:"0 0 14px"}}>{form.type==="revenue"?"Use this form only for money received. Revenue stays Pending Verification until Finance approves the proof.":"Use this form only for money paid out. Debit entries require supporting proof/voucher before posting."}</p></div>{editingId&&<span style={{padding:"4px 9px",background:"#fff4cf",color:"#765b09",borderRadius:999,fontSize:14,fontWeight:800}}>Super Admin correction · audited</span>}</div>
        <div className="finance-grid" style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:12}}>
          {editingId&&<Field title="Transaction"><select disabled style={{...field,background:"#f5f5f5"}} value={form.type}><option value="revenue">Revenue / Receipt</option><option value="expense">Expense / Payment</option><option value="adjustment">Adjustment (+ / -)</option></select></Field>}
          {form.type==="adjustment"&&<Field title="Adjustment direction"><select disabled={!!editingId} style={field} value={form.direction} onChange={(e)=>setForm({...form,direction:e.target.value as any})}><option value="credit">Plus / Credit</option><option value="debit">Minus / Debit</option></select></Field>}
          <Field title="Search & link approved member (optional)"><div style={{position:"relative"}}><input style={field} placeholder="Type Atif, Khalid, member no..." value={memberQuery} onFocus={()=>setMemberSearchOpen(true)} onChange={(e)=>{setMemberQuery(e.target.value);setMemberSearchOpen(true);setForm(old=>({...old,memberId:""}));}}/>{selectedMember&&<div style={{marginTop:5,fontSize:14,color:GREEN,fontWeight:800}}>Linked: {selectedMember.fullName} · {selectedMember.memberNo} <button type="button" onClick={()=>{setForm({...form,memberId:""});setMemberQuery("");setMemberSearchOpen(true);}} style={{border:0,background:"transparent",color:"#9b2c2c",cursor:"pointer",fontSize:14}}>Clear</button></div>}{memberError&&<div role="alert" style={{marginTop:6,fontSize:14,color:"#9b2c2c"}}>{memberError} <button type="button" disabled={memberLoading} onClick={()=>void loadMembers()} style={secondary}>Retry</button></div>}{memberSearchOpen&&memberQuery.trim().length>=2&&memberLoading&&<div role="status" style={{fontSize:14,marginTop:5}}>Loading approved members…</div>}{memberSearchOpen&&memberQuery.trim().length>=2&&!memberLoading&&!memberError&&<div className="member-results" style={{position:"absolute",zIndex:30,left:0,right:0,top:46,background:"white",border:`1px solid ${BORDER}`,borderRadius:9,boxShadow:"0 12px 28px rgba(0,0,0,.14)",maxHeight:260,overflowY:"auto"}}><div style={{padding:"7px 10px",fontSize:14,color:"#44574E",background:BG,borderBottom:`1px solid ${BORDER}`}}>{visibleMembers.length} matching member{visibleMembers.length===1?"":"s"}. Tap a name to link.</div>{visibleMembers.map((m)=><button type="button" key={m.id} onClick={()=>selectMember(m.id)} style={{width:"100%",display:"block",textAlign:"left",padding:"9px 11px",border:0,borderBottom:`1px solid ${BORDER}`,background:m.id===form.memberId?"#eef7f1":"white",cursor:"pointer"}}><strong style={{display:"block",fontSize:14,color:"#26382d"}}>{m.fullName}</strong><span style={{fontSize:14,color:"#44574E"}}>{m.memberNo}{m.email?` · ${m.email}`:""}</span></button>)}{!visibleMembers.length&&<div style={{padding:14,fontSize:14,color:"#44574E"}}>No matching approved member.</div>}</div>}</div></Field>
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
          <Field title={form.type==="expense"?"Expense proof / voucher *":"Payment proof / slip *"}><label style={{...field,display:"flex",alignItems:"center",justifyContent:"center",gap:7,cursor:"pointer",borderStyle:"dashed",color:form.proofUrl?GREEN:"#44574E",fontWeight:700}}>{form.proofUrl?<><FileCheck2 size={15}/> Proof uploaded</>:<><Upload size={15}/> {uploading?"Uploading...":"Upload image / PDF"}</>}<input type="file" accept="image/*,.pdf" style={{display:"none"}} onChange={handleProofUpload}/></label>{form.proofUrl&&<button type="button" onClick={()=>void openDocument(form.proofUrl)} style={{border:0,background:"transparent",color:GREEN,fontSize:14,cursor:"pointer",marginTop:4}}>View uploaded proof</button>}</Field>
        </div>
        {showHeadForm&&<div style={{background:BG,border:`1px solid ${BORDER}`,borderRadius:10,padding:12,marginTop:12}}><strong style={{color:GREEN,fontSize:14}}>Create reusable {form.type} head</strong><div className="finance-grid" style={{display:"grid",gridTemplateColumns:"1.2fr .7fr 1.5fr",gap:8,marginTop:8}}><input style={field} placeholder="New head name" value={newHead.name} onChange={(e)=>setNewHead({...newHead,name:e.target.value})}/><input style={field} type="number" min="0" placeholder="Default amount (optional)" value={newHead.defaultAmount} onChange={(e)=>setNewHead({...newHead,defaultAmount:e.target.value})}/><input style={field} placeholder="Head note / purpose" value={newHead.notes} onChange={(e)=>setNewHead({...newHead,notes:e.target.value})}/></div><div style={{display:"flex",gap:7,marginTop:8}}><button style={primary} onClick={()=>void saveHead()}><Save size={13}/> Save Head</button><button style={secondary} onClick={()=>setShowHeadForm(false)}>Cancel</button></div></div>}
        <div style={{marginTop:12}}><MultiImageUpload label="Supporting documents / additional proof (optional)" images={form.supportingDocuments} onChange={(images)=>setForm({...form,supportingDocuments:images})}/></div>
        <div style={{marginTop:12}}><Field title="Remarks / purpose"><textarea style={{...field,minHeight:72}} placeholder={form.category==="Contribution"?"Required: what is this contribution for?":"Details / verification context"} value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})}/></Field></div>
        <div style={{display:"flex",gap:8,marginTop:12,flexWrap:"wrap"}}><button disabled={saving||uploading||Boolean(editingId&&!isSuperAdmin)} style={{...primary,opacity:saving||uploading?.6:1}} onClick={()=>void saveTransaction()}><Save size={14}/> {editingId?"Save Audited Correction":form.type==="revenue"?"Submit for Verification":"Post & Lock Entry"}</button>{editingId&&<button style={secondary} onClick={resetForm}>Cancel Edit</button>}</div>
        </>}
      </section>

      {/* Income, expenses and the full ledger are one table with a different starting filter. */}
      <section id="finance-ledger" className="finance-workspace fin" hidden={!inLedger} style={{scrollMarginTop:16}}>
        {inLedger&&<FinanceLedgerPanel direction={workspace==="finance-income"?"credit":workspace==="finance-expenses"?"debit":"all"} isSuperAdmin={isSuperAdmin} refreshKey={refreshKey} accounts={custodians}
          onEdit={row=>editRow(asLedger(row))} onArchive={row=>void archiveRow(asLedger(row))} onRestore={row=>void restoreRow(asLedger(row))} onPdf={row=>void downloadPdf(asLedger(row))} onAudit={row=>void openAudit(asLedger(row))}/>}
      </section>
      <section id="finance-reports" className="finance-workspace fin" hidden={workspace!=="finance-reports"}>{workspace==="finance-reports"&&<FinanceReportsPanel accounts={custodians}/>}{workspace==="finance-reports"&&<div style={{marginTop:22}}><h2 style={{color:GREEN,fontSize:22,margin:"0 0 14px"}}>Charts and totals · گراف</h2>
        {overview&&<FinanceOverviewPanel data={overview} onLedger={()=>drillLedger("all")} onAccounts={()=>openWorkspace("finance-accounts")} onReconcile={()=>openWorkspace("finance-reconciliation")}/>}
        <div style={{height:16}}/>
      {summary && <PostedLedgerChart summary={summary} />}
      {summary && <details style={{...panel, marginTop: 16}}><summary style={{color:GREEN,fontWeight:700,cursor:"pointer"}}>Historical membership payments · Information only</summary><p><strong>{summary.historicalRecordedMembers ?? "Unavailable"}</strong> active approved members marked Recorded; <strong>{summary.newlyRecordedMembers ?? "Unavailable"}</strong> explicitly confirmed through the historical action.</p><p><strong>{summary.historicalReceiptReferences ?? "Unavailable"}</strong> original receipt references confirmed; <strong>{summary.historicalNoticesAccepted ?? "Unavailable"}</strong> member notices accepted by SMTP (not confirmed inbox delivery).</p><p style={{fontSize:14}}>Payments received before the online system are membership-status records only. No new credit, balance movement, transaction serial or receipt is generated by this action.</p></details>}
      <details style={{...panel,marginTop:16}}><summary style={{fontWeight:700,color:GREEN,cursor:"pointer"}}>Payment control & accounting rules</summary><div style={{marginTop:12}}><div style={{padding:"11px 13px",border:"1px solid #d8c483",background:"#fff9e9",borderRadius:9,marginBottom:14,fontSize:14,color:"#4f5f55",display:"flex",gap:8,alignItems:"flex-start"}}><FileCheck2 size={17} color={GREEN}/><span><b>Payment control:</b> uploaded or manually entered revenue remains <b>Pending Verification</b> and is excluded from ledger totals. Finance/Accounts must open the slip, match sender/reference and approve it. Only then is a receipt and locked ledger entry created. Expenses require proof before posting.</span></div></div></details>
      </div>}</section>
      <section id="finance-reconciliation" className="finance-workspace fin" hidden={workspace!=="finance-reconciliation"}>{workspace==="finance-reconciliation"&&<FinanceReconciliationPanel refreshKey={refreshKey}/>}</section>
      <section id="finance-fees" className="finance-workspace fin" hidden={workspace!=="finance-fees"}>{workspace==="finance-fees"&&<FeesPanel place="finance" canEdit={["admin","super_admin"].includes(role||"")}/>}</section>
      <section id="finance-audit" className="finance-workspace fin" hidden={workspace!=="finance-audit"}>{workspace==="finance-audit"&&<FinanceAuditPanel refreshKey={refreshKey}/>}</section>
      </main>
    </div>
    <Dialog.Root open={Boolean(auditFor)} onOpenChange={open=>{if(!open){setAuditFor(null);setAuditRows([]);}}}><Dialog.Portal><Dialog.Overlay className="fin-overlay"/><Dialog.Content className="fin-dialog" onCloseAutoFocus={returnFocus} aria-describedby={undefined}>
      {auditFor&&<><div style={{display:"flex",justifyContent:"space-between",gap:12,marginBottom:14}}><div><Dialog.Title style={{margin:0,fontSize:20,color:GREEN}}>Audit history</Dialog.Title><div>{auditFor.receiptNo||auditFor.voucherNo||auditFor.transactionNo} · {auditFor.partyName}</div></div><Dialog.Close className="fin-btn" aria-label="Close audit history"><X size={18}/></Dialog.Close></div>
        {auditLoading?<p role="status">Loading audit history…</p>:auditRows.length?<AuditList rows={auditRows}/>:<p>No audit events found.</p>}</>}
    </Dialog.Content></Dialog.Portal></Dialog.Root>
  </div>;
}

const asLedger = (row: LedgerRow) => row as unknown as FinanceLedgerRow;

function StatusPill({status}:{status:string}) {
  const good=status==="approved", bad=status==="rejected";
  return <span style={{display:"inline-block",padding:"4px 8px",borderRadius:999,fontSize:14,fontWeight:800,textTransform:"capitalize",background:good?"#dcfce7":bad?"#fee2e2":"#fef3c7",color:good?"#166534":bad?"#991b1b":"#854d0e"}}>{status}</span>;
}
function FinanceMetric({title,value,icon:Icon,description,href,onOpen}:{title:string;value:string|null;icon:any;description:string;href:string;onOpen:()=>void}){return <a href={href} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();onOpen()}}} style={{...panel,display:"block",textDecoration:"none",color:GREEN,minWidth:0}}><Icon size={21} color={GOLD}/><p style={{margin:"10px 0 5px",fontSize:14,color:"#44574E"}}>{title}</p><strong style={{fontSize:"clamp(17px,4.4vw,27px)",display:"block",overflowWrap:"anywhere"}}>{value??"Unavailable"}</strong><div style={{marginTop:10,fontSize:14}}>{description} →</div></a>}
