import { membershipLabel } from "../../lib/membershipCategory";
// AEA-068 Historical Members (Master Policy PR #117). Super Admin workspace.
// Deliberately contains NO payment, fee, receipt or finance field (HM-02).
import { AddedCategoryOptions, useCategoryNames } from "../AddedCategoryOptions";
import { useEffect, useState } from "react";
import { History, Plus, RefreshCw, CheckCircle, RotateCcw, X } from "lucide-react";
import {
  addHistoricalMember, fetchHistoricalRegistry, reviewHistoricalMembership, fetchHistoricalCandidates, bulkApproveHistorical, type HistoricalCandidate,
  HISTORICAL_SOURCE_LABELS, type HistoricalEvidence, type HistoricalRegistryRow, type HistoricalSourceType, type Member, type MembershipType,
} from "../../lib/memberStore";
import { smartSearchMatch } from "../../lib/smartSearch";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";
const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "9px 11px", border: "1px solid #d9e2dc", borderRadius: 10, background: "white", fontSize: 14 };
const label: React.CSSProperties = { display: "grid", gap: 6, color: GREEN, fontSize: 13, fontWeight: 800 };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: GREEN, color: "white", border: 0, borderRadius: 10, padding: "9px 13px", fontWeight: 800, fontSize: 14, cursor: "pointer" };
const btn2: React.CSSProperties = { ...btn, background: "white", color: GREEN, border: "1px solid #cbd8cf" };
const tiny: React.CSSProperties = { ...btn2, padding: "5px 8px", fontSize: 11, borderRadius: 6 };
const panel: React.CSSProperties = { background: "white", borderRadius: 12, padding: 20, boxShadow: "0 2px 12px rgba(0,0,0,.06)", marginBottom: 16 };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 };
const th: React.CSSProperties = { padding: "10px 8px", textAlign: "left", color: "#777", fontSize: 12, textTransform: "uppercase" };
const td: React.CSSProperties = { padding: "10px 8px", fontSize: 13, borderTop: "1px solid #eef2ef", verticalAlign: "top" };
const CATEGORY: Record<string, string> = { ordinary: "Annual", life: "Lifetime", patron: "Patron", overseas: "Overseas" };
const STATE: Record<string, string> = { pending_review: "Awaiting review", approved: "Approved historical", returned: "Returned for correction" };

const blankEvidence = (): HistoricalEvidence => ({ sourceType: "original_register", sourceReference: "", originalAdmissionDate: "", reason: "" });

function EvidenceFields({ value, onChange }: { value: HistoricalEvidence; onChange: (v: HistoricalEvidence) => void }) {
  return <div style={grid}>
    <label style={label}>Evidence source *<select style={field} value={value.sourceType} onChange={e => onChange({ ...value, sourceType: e.target.value as HistoricalSourceType })}>
      {Object.entries(HISTORICAL_SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label style={label}>Register / evidence reference *<input style={field} value={value.sourceReference} placeholder="e.g. Register 2, page 14, entry 7" onChange={e => onChange({ ...value, sourceReference: e.target.value })} /></label>
    <label style={label}>Original membership date (if known)<input style={field} value={value.originalAdmissionDate || ""} placeholder="YYYY or YYYY-MM-DD — leave blank if unknown" onChange={e => onChange({ ...value, originalAdmissionDate: e.target.value })} /></label>
    <label style={{ ...label, gridColumn: "1/-1" }}>Office decision note * (min 10 characters)<textarea style={{ ...field, minHeight: 60 }} value={value.reason} onChange={e => onChange({ ...value, reason: e.target.value })} /></label>
  </div>;
}

const evidenceProblem = (e: HistoricalEvidence) =>
  e.sourceReference.trim().length < 3 ? "Enter the register or evidence reference." :
  e.reason.trim().length < 10 ? "The decision note must be at least 10 characters." :
  e.originalAdmissionDate && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(e.originalAdmissionDate.trim()) ? "Original date must be YYYY, YYYY-MM or YYYY-MM-DD." : "";

// Row-level review dialog, also opened from the main member list.
export function HistoricalReviewDialog({ member, onClose, onDone }: { member: Pick<Member, "id" | "fullName" | "memberNo" | "status"> & { isArchived?: boolean }; onClose: () => void; onDone: (msg: string) => void }) {
  const [ev, setEv] = useState<HistoricalEvidence>(blankEvidence());
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const blocked = ["suspended", "expired", "deceased", "inactive"].includes(member.status) || member.isArchived;
  async function submit(decision: "approve" | "return") {
    const p = evidenceProblem(ev); if (p) { setError(p); return; }
    setBusy(true); setError("");
    try {
      const r = await reviewHistoricalMembership(member.id, decision, { ...ev, sourceReference: ev.sourceReference.trim(), reason: ev.reason.trim(), originalAdmissionDate: ev.originalAdmissionDate?.trim() });
      onDone(decision === "approve" ? `${member.fullName} (${member.memberNo}) is now an approved historical member. No finance record was created or changed.` : `${member.fullName}: historical review returned for correction.`);
      void r;
    } catch (e: any) { setError(e?.message || "Review could not be saved."); } finally { setBusy(false); }
  }
  return <div role="dialog" aria-modal="true" aria-label="Review historical membership" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 1000, display: "grid", placeItems: "center", padding: 16 }}>
    <div style={{ ...panel, maxWidth: 760, width: "100%", maxHeight: "92vh", overflow: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ color: GREEN, margin: 0 }}>Review Historical Membership</h2><button aria-label="Close" style={tiny} onClick={onClose}><X size={14} /></button></div>
      <p style={{ color: "#555" }}><b>{member.fullName}</b> · {member.memberNo} · current status: {member.status}</p>
      <p style={{ background: "#f2f8f4", border: "1px solid #d7e2da", borderRadius: 8, padding: 10, fontSize: 13 }}>Approving confirms this person was a member before the online system. Membership becomes <b>Approved</b> on a <b>historical basis</b>. Member No, CNIC, category, documents and all finance records stay exactly as they are; no fee, receipt or finance approval is involved.</p>
      {blocked ? <p role="alert" style={{ color: "#b91c1c" }}>A {member.isArchived ? "archived" : member.status} record is not restored by historical recognition. Use the dedicated status review or restore first.</p> : <EvidenceFields value={ev} onChange={setEv} />}
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14, flexWrap: "wrap" }}>
        <button style={btn2} onClick={onClose}>Cancel</button>
        {!blocked && <><button disabled={busy} style={btn2} onClick={() => void submit("return")}><RotateCcw size={14} /> Return for correction</button>
          <button disabled={busy} style={btn} onClick={() => void submit("approve")}><CheckCircle size={14} /> {busy ? "Saving..." : "Approve historical membership"}</button></>}
      </div>
    </div>
  </div>;
}

type AddForm = HistoricalEvidence & { fullName: string; fatherName: string; cnic: string; phone: string; email: string; address: string; city: string; gender: "male" | "female" | "other"; dob: string; membershipType: MembershipType; memberNo: string; approveNow: boolean };
const blankAdd = (): AddForm => ({ ...blankEvidence(), fullName: "", fatherName: "", cnic: "", phone: "", email: "", address: "", city: "Faisalabad", gender: "male", dob: "", membershipType: "ordinary", memberNo: "", approveNow: true });

// One Super Admin decision for a selected group (e.g. the whole original imported list).
// Sent in batches of 40; each member is still decided and audited individually on the server.
function BulkHistoricalSection({ onDone }: { onDone: (msg: string) => void }) {
  const [rows, setRows] = useState<HistoricalCandidate[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [ev, setEv] = useState<HistoricalEvidence>({ sourceType: "csv_import", sourceReference: "Original imported membership list", originalAdmissionDate: "", reason: "" });
  const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(""); const [error, setError] = useState("");
  const [skipped, setSkipped] = useState<Array<{ memberNo: string; reason: string }>>([]);
  async function load() { setError(""); try { const d = await fetchHistoricalCandidates(); setRows(d.rows); setPicked(new Set()); } catch (e: any) { setError(e?.message || "Could not load members."); } }
  const eligible = (rows || []).filter(r => !r.onlinePayment);
  const pick = (filter: (r: HistoricalCandidate) => boolean) => setPicked(new Set(eligible.filter(filter).map(r => r.id)));
  async function run() {
    const p = evidenceProblem(ev); if (p) { setError(p); return; }
    const ids = [...picked]; if (!ids.length) { setError("Select at least one member."); return; }
    const unlisted = eligible.filter(r => picked.has(r.id) && !r.imported).length;
    if (!window.confirm(`Approve ${ids.length} members as HISTORICAL members (joined before the online system)?\n\n${unlisted ? `${unlisted} of them are NOT in the original imported list. Continue only if the old register proves their membership.\n\n` : ""}Evidence: ${HISTORICAL_SOURCE_LABELS[ev.sourceType]} — ${ev.sourceReference}\n\nMember No, CNIC, category, documents and all finance records stay unchanged. No fee, receipt or finance entry is created. Each member is recorded individually in the audit log.`)) return;
    setBusy(true); setError(""); setSkipped([]); let done = 0; const skip: Array<{ memberNo: string; reason: string }> = [];
    try {
      for (let i = 0; i < ids.length; i += 40) {
        setProgress(`Processing ${Math.min(i + 40, ids.length)} of ${ids.length}…`);
        const r = await bulkApproveHistorical(ids.slice(i, i + 40), { ...ev, sourceReference: ev.sourceReference.trim(), reason: ev.reason.trim(), originalAdmissionDate: ev.originalAdmissionDate?.trim() });
        done += r.approved; skip.push(...r.skipped);
      }
      setSkipped(skip); onDone(`${done} members approved as historical members.${skip.length ? ` ${skip.length} skipped (see list).` : ""} No finance record was created or changed.`);
      await load();
    } catch (e: any) { setError((e?.message || "Bulk approval stopped.") + ` ${done} were approved before it stopped; run again to continue — already approved members are not repeated.`); await load(); }
    finally { setBusy(false); setProgress(""); }
  }
  return <section style={panel} aria-label="Bulk historical recognition">
    <h3 style={{ color: GREEN, marginTop: 0 }}>Bulk Historical Recognition — many members at once</h3>
    <p style={{ fontSize: 13, color: "#555" }}>Use one office decision for a whole group, such as everyone from the original imported list. The choice rests on the original list and your evidence, never on a payment status. Members who joined online, suspended, expired, deceased, inactive or archived records are never included.</p>
    {!rows ? <button style={btn} onClick={() => void load()}>Load eligible members</button> : <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
        <button style={btn2} onClick={() => pick(r => r.imported)}>Select original imported list ({eligible.filter(r => r.imported).length})</button>
        <button style={btn2} onClick={() => pick(() => true)}>Select all eligible ({eligible.length})</button>
        <button style={btn2} onClick={() => setPicked(new Set())}>Clear</button>
      </div>
      <div style={{ maxHeight: 260, overflow: "auto", border: "1px solid #eef2ef", borderRadius: 8, marginBottom: 12 }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}><tbody>{(rows || []).map(r => <tr key={r.id}>
          <td style={td}><input type="checkbox" aria-label={"Select " + r.memberNo} disabled={r.onlinePayment || busy} checked={picked.has(r.id)} onChange={e => setPicked(old => { const n = new Set(old); e.target.checked ? n.add(r.id) : n.delete(r.id); return n; })} /></td>
          <td style={td}><b>{r.memberNo}</b> · {r.fullName} <span style={{ color: "#777" }}>s/o {r.fatherName}</span></td>
          <td style={td}>{r.status}</td><td style={td}>{CATEGORY[r.membershipType] || membershipLabel(r.membershipType)}</td>
          <td style={td}>{r.onlinePayment ? "Joined online — review individually" : r.imported ? "Imported list" : "Not in the imported list — check the register"}</td></tr>)}</tbody></table>
      </div>
      <EvidenceFields value={ev} onChange={setEv} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
        <button disabled={busy || !picked.size} style={btn} onClick={() => void run()}><CheckCircle size={14} /> {busy ? progress : `Approve ${picked.size} selected as historical members`}</button>
        {error && <span role="alert" style={{ color: "#b91c1c" }}>{error}</span>}
      </div>
      {!!skipped.length && <details open style={{ marginTop: 10, fontSize: 13 }}><summary>{skipped.length} skipped — review individually</summary><ul>{skipped.map(s => <li key={s.memberNo}>{s.memberNo}: {s.reason}</li>)}</ul></details>}
    </>}
  </section>;
}

export function HistoricalMembersPanel({ onChanged, onOpenProfile }: { onChanged: () => void; onOpenProfile: (id: string) => void }) {
  useCategoryNames();
  const [rows, setRows] = useState<HistoricalRegistryRow[]>([]);
  const [counts, setCounts] = useState({ historical: 0, pending: 0, returned: 0 });
  const [error, setError] = useState(""); const [message, setMessage] = useState("");
  const [showAdd, setShowAdd] = useState(false); const [form, setForm] = useState<AddForm>(blankAdd());
  const [busy, setBusy] = useState(false); const [q, setQ] = useState("");
  const [review, setReview] = useState<HistoricalRegistryRow | null>(null);
  async function refresh() {
    try { const d = await fetchHistoricalRegistry(); setRows(d.rows); setCounts(d.counts); setError(""); }
    catch (e: any) { setError(e?.message || "Could not load historical members."); }
  }
  useEffect(() => { void refresh(); }, []);
  const set = <K extends keyof AddForm>(k: K, v: AddForm[K]) => setForm(f => ({ ...f, [k]: v }));
  async function save() {
    const p = form.fullName.trim().length < 2 || form.fatherName.trim().length < 2 ? "Full name and father name are required." :
      form.phone.replace(/\D/g, "").length < 10 ? "A phone number of at least 10 digits is required." :
      form.cnic && form.cnic.replace(/\D/g, "").length !== 13 ? "CNIC must have 13 digits, or leave it blank and add it later." : evidenceProblem(form);
    if (p) { setError(p); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const r = await addHistoricalMember({ ...form, fullName: form.fullName.trim(), fatherName: form.fatherName.trim(), sourceReference: form.sourceReference.trim(), reason: form.reason.trim() });
      setMessage(`${form.fullName} added as ${r.memberNo} — ${r.reviewState === "approved" ? "approved historical member" : "awaiting historical review"}. No finance record created.`);
      setForm(blankAdd()); setShowAdd(false); await refresh(); onChanged();
    } catch (e: any) { setError(e?.message || "Historical member could not be added."); } finally { setBusy(false); }
  }
  const visible = rows.filter(r => !q.trim() || smartSearchMatch([r.fullName, r.memberNo, r.fatherName, r.city], q));
  return <div>
    <section style={panel}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <div><h2 style={{ color: GREEN, margin: 0, display: "flex", gap: 8, alignItems: "center" }}><History size={20} color={GOLD} /> Historical Members</h2>
          <p style={{ color: "#666", margin: "6px 0 0", fontSize: 13 }}>Members who joined before the online system. Recognition is an office decision with evidence — never a payment or finance action.</p></div>
        <div style={{ display: "flex", gap: 8 }}><button style={btn2} onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button><button style={btn} onClick={() => { setShowAdd(s => !s); setError(""); }}><Plus size={14} /> Add Historical Member</button></div>
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: 14, flexWrap: "wrap", fontSize: 13 }}><b>Approved historical: {counts.historical}</b><span>Awaiting review: {counts.pending}</span><span>Returned: {counts.returned}</span></div>
      <p style={{ fontSize: 12, color: "#666", marginTop: 10 }}><b>Membership card:</b> an approved historical member gets the card automatically once the profile is complete (address, phone, real email, 13-digit CNIC, both CNIC photos, date of birth, age 18+) and <b>Web</b> publishing is ticked with the member's consent. The member list shows "Card: Required: …" for anything missing.</p>
      <p style={{ fontSize: 12, color: "#666", marginTop: 10 }}>To recognize an <b>existing imported member</b>, open <b>Members &amp; Approvals</b> and use <b>Review Historical Membership</b> on that member's row — the original record, number and documents are kept.</p>
    </section>
    {message && <p role="status" style={{ background: "#dcfce7", color: "#166534", padding: 10, borderRadius: 8 }}>{message}</p>}
    {error && <p role="alert" style={{ background: "#fee2e2", color: "#b91c1c", padding: 10, borderRadius: 8 }}>{error}</p>}
    <BulkHistoricalSection onDone={msg => { setMessage(msg); void refresh(); onChanged(); }} />
    {showAdd && <section style={panel} aria-label="Add historical member">
      <h3 style={{ color: GREEN, marginTop: 0 }}>Add Historical Member (not yet in the system)</h3>
      <p style={{ fontSize: 12, color: "#666" }}>The system checks Member No, CNIC, email and name + father name + phone against all records, including archived ones. If a match exists, open that original record instead.</p>
      <div style={grid}>
        <label style={label}>Full name *<input style={field} value={form.fullName} onChange={e => set("fullName", e.target.value)} /></label>
        <label style={label}>Father name *<input style={field} value={form.fatherName} onChange={e => set("fatherName", e.target.value)} /></label>
        <label style={label}>Phone *<input style={field} value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="03xx-xxxxxxx" /></label>
        <label style={label}>CNIC (13 digits, optional)<input style={field} value={form.cnic} onChange={e => set("cnic", e.target.value)} placeholder="33100-1234567-1" /></label>
        <label style={label}>Email (optional)<input style={field} value={form.email} onChange={e => set("email", e.target.value)} /></label>
        <label style={label}>City<input style={field} value={form.city} onChange={e => set("city", e.target.value)} /></label>
        <label style={label}>Gender<select style={field} value={form.gender} onChange={e => set("gender", e.target.value as AddForm["gender"])}><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
        <label style={label}>Date of birth<input type="date" style={field} value={form.dob} onChange={e => set("dob", e.target.value)} /></label>
        <label style={{ ...label, gridColumn: "1/-1" }}>Address<input style={field} value={form.address} onChange={e => set("address", e.target.value)} /></label>
        <label style={label}>True original category *<select style={field} value={form.membershipType} onChange={e => set("membershipType", e.target.value as MembershipType)}><option value="ordinary">Annual</option><option value="life">Lifetime</option><option value="patron">Patron</option><option value="overseas_life">Overseas Lifetime</option><option value="overseas">Overseas Annual</option><AddedCategoryOptions /></select></label>
        <label style={label}>Original Member No (only if evidenced)<input style={field} value={form.memberNo} onChange={e => set("memberNo", e.target.value)} placeholder="Leave blank to auto-number" /></label>
      </div>
      <h4 style={{ color: GREEN }}>Historical membership evidence</h4>
      <EvidenceFields value={form} onChange={v => setForm(f => ({ ...f, ...v }))} />
      <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 13 }}><input type="checkbox" checked={form.approveNow} onChange={e => set("approveNow", e.target.checked)} /> Approve historical membership now (Super Admin decision). Untick to save for review later.</label>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}><button style={btn2} onClick={() => setShowAdd(false)}>Cancel</button><button disabled={busy} style={btn} onClick={() => void save()}><CheckCircle size={14} /> {busy ? "Saving..." : "Save Historical Member"}</button></div>
    </section>}
    <section style={panel}>
      <input aria-label="Search historical members" style={{ ...field, marginBottom: 12 }} placeholder="Search name, Member No, father name, city" value={q} onChange={e => setQ(e.target.value)} />
      <div style={{ overflowX: "auto" }}><table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse" }}>
        <thead><tr>{["Member", "Category", "Membership", "Historical review", "Evidence", "Actions"].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>{visible.map(r => <tr key={r.id}>
          <td style={td}><b>{r.memberNo}</b><br />{r.fullName}<br /><span style={{ color: "#777" }}>s/o {r.fatherName} · {r.city}</span></td>
          <td style={td}>{CATEGORY[r.membershipType] || membershipLabel(r.membershipType)}</td>
          <td style={td}>{r.isArchived ? "Archived" : r.status}{r.membershipBasis === "historical" && <><br /><span style={{ color: GREEN, fontWeight: 700 }}>Historical basis</span></>}</td>
          <td style={td}>{STATE[r.reviewState || ""] || (r.membershipBasis === "historical" ? "Approved historical" : "—")}{r.reviewedByName && <><br /><span style={{ color: "#777" }}>{r.reviewedByName}{r.reviewedAt ? " · " + new Date(r.reviewedAt).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" }) : ""}</span></>}</td>
          <td style={td}>{r.sourceType ? HISTORICAL_SOURCE_LABELS[r.sourceType] : "—"}{r.sourceReference && <><br /><span style={{ color: "#777" }}>{r.sourceReference}</span></>}{r.originalAdmissionDate && <><br />Since {r.originalAdmissionDate}</>}</td>
          <td style={td}><div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}><button style={tiny} onClick={() => onOpenProfile(r.id)}>Open / Edit Profile</button>{r.membershipBasis !== "historical" && !r.isArchived && <button style={tiny} onClick={() => setReview(r)}>Review</button>}</div></td>
        </tr>)}{!visible.length && <tr><td style={td} colSpan={6}>No historical members yet.</td></tr>}</tbody>
      </table></div>
    </section>
    {review && <HistoricalReviewDialog member={{ id: review.id, fullName: review.fullName, memberNo: review.memberNo, status: review.status as Member["status"], isArchived: review.isArchived }} onClose={() => setReview(null)} onDone={msg => { setReview(null); setMessage(msg); void refresh(); onChanged(); }} />}
  </div>;
}
