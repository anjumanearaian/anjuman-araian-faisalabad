// GOV-02/03/04/09: one fee screen model for Settings and Finance. All values come from /api/fees.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { apiClient } from "../../../lib/apiClient";
import { bazaarText, type BazaarTerms, type BusinessFee, type MembershipFee, type PromoRate } from "../../../../../backend/lib/membershipFees";
import { Notice, plain } from "../finance/shared";

export type { BusinessFee, MembershipFee };
export type Stage = "document_review" | "office_processing" | "contact_closure";
export type FreeScope = "all" | "members" | "non_members";
export type MatrimonialTerms = { member: number; nonMember: number; freeFrom: string | null; freeUntil: string | null; freeOpen: boolean; freeScope: FreeScope; mandatoryAdvance: boolean; advanceStage: Stage };
export type Proposal = { id: string; reason: string; baseVersion: string; submittedBy: string; submittedRole: string; submittedAt: string | null; assignedTo: string | null; own: boolean; canApprove: boolean; requiresSingleOfficerReason: boolean };
export type FeesView = {
  me: { id: string | null; name: string; role: string; canApplyNow?: boolean };
  approvers: Array<{ id: string; name: string; role: string }>;
  membership: { version: string; approvedBy: string | null; approvedAt: string | null; tiers: MembershipFee[]; executiveFee: number; business: BusinessFee[]; rates: PromoRate[]; bazaar: BazaarTerms; pending: (Proposal & { tiers: MembershipFee[]; executiveFee: number; business: BusinessFee[]; rates: PromoRate[]; bazaar: BazaarTerms }) | null };
  matrimonial: { available: boolean; active: MatrimonialTerms & { version: string; freeNow: boolean }; pending: (Proposal & MatrimonialTerms) | null };
  history: Array<{ id: string; kind: string; decision: string; by: string | null; at: string; reason: string; changes: string[] }>;
  emailed?: boolean;
};
export type Act = (body: Record<string, unknown>, done: string) => Promise<boolean>;

export function useFees() {
  const [view, setView] = useState<FeesView | null>(null), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try { setView(await apiClient<FeesView>("/fees", { cache: "no-store" })); } catch (e: any) { setError(e?.message || "Fees could not be loaded."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act: Act = async (body, done) => {
    setBusy(true); setError(""); setMessage("");
    try {
      const next = await apiClient<FeesView>("/fees", { method: "POST", body: JSON.stringify(body) });
      setView(next);
      setMessage((body.applyNow ? "Saved. The new fee is in force now." : done) + (next.emailed === true ? " The approver has been told by email." : next.emailed === false ? " No email was sent, so please tell the approver yourself." : ""));
      // The answer is at the top of the fees; on a phone the button is far below it.
      window.setTimeout(() => document.getElementById("fee-answer")?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
      return true;
    } catch (e: any) { setError(e?.message || "The change could not be saved."); return false; }
    finally { setBusy(false); }
  };
  return { view, error, message, busy, load, act };
}

export const rs = (n: number) => (n === 0 ? "Free" : `Rs. ${n.toLocaleString("en-US")}`);
export const dateText = (d?: string | null) => (d ? new Date(d.length === 10 ? d + "T00:00:00Z" : d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: d.length === 10 ? "UTC" : "Asia/Karachi" }) : "");
export const timeText = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" }) : "");
export const roleText = (role: string) => plain(role).replace("admin", "Admin").replace("secretary", "Secretary");
export const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);

/** Approver and reason, asked the same way for every fee change. */
export function SubmitBox({ view, busy, blocked, onSubmit, children, note }: { view: FeesView; busy: boolean; blocked?: string; onSubmit: (reason: string, assignedTo: string | null, applyNow: boolean) => void; children?: ReactNode; note?: string }) {
  const [reason, setReason] = useState(""), [approver, setApprover] = useState(""), [problem, setProblem] = useState("");
  const others = view.approvers.filter((o) => o.id !== view.me.id), alone = view.me.canApplyNow === true;
  const go = (now: boolean) => { if (blocked) return setProblem(blocked); if (reason.trim().length < (now ? 10 : 5)) return setProblem(now ? "Write the reason in at least 10 letters." : "Please write the reason."); onSubmit(reason.trim(), now ? null : approver || null, now); };
  return <div className="fin-stack" style={{ borderTop: "1px solid #D9DFD9", paddingTop: 16 }}>
    {children}
    {!others.length && !alone && <Notice kind="error">There is no other Finance Secretary or Super Admin account, so nobody can approve this yet. Please add a Finance Secretary in <a href="/admin/users">User accounts</a> first.</Notice>}
    <div className="fin-filters">
      {!alone && <label className="fin-field">Who should approve?<select value={approver} onChange={(e) => setApprover(e.target.value)}><option value="">Any Finance Secretary or other Super Admin</option>{others.map((o) => <option key={o.id} value={o.id}>{roleText(o.role)}: {o.name}</option>)}</select></label>}
      <label className="fin-field fin-wide" style={alone ? { gridColumn: "1 / -1" } : undefined}>Reason<input type="text" maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setProblem(""); }} placeholder="For example: decided in the meeting of 20 December" /></label>
    </div>
    {problem && <Notice kind="error">{problem}</Notice>}
    <div className="fin-row">{alone
      ? <button type="button" className="fin-btn fin-main" disabled={busy} onClick={() => go(true)}>{busy ? "Saving…" : "Save and use now"}</button>
      : <button type="button" className="fin-btn fin-main" disabled={busy} onClick={() => go(false)}>{busy ? "Sending…" : "Submit for approval"}</button>}
      <span className="fin-muted">{alone ? "The website, forms and receipts change at once. Your name and reason are kept in the fee history. Fees already given to a case do not change." : note || "The current fee stays in force until it is approved."}</span></div>
  </div>;
}

/** What is waiting, who sent it, who can approve it, and the buttons this officer may use. */
export function ProposalCard({ title, view, proposal, rows, prefix, busy, act, onEdit }: { title: string; view: FeesView; proposal: Proposal; rows: Array<[string, string, string]>; prefix: "membership_fees" | "matrimonial_fee"; busy: boolean; act: Act; onEdit?: () => void }) {
  const [ask, setAsk] = useState<"" | "approve" | "reject" | "withdraw">(""), [reason, setReason] = useState("");
  const chosen = view.approvers.find((o) => o.id === proposal.assignedTo);
  const eligible = view.approvers.filter((o) => proposal.own ? o.id !== view.me.id : o.name !== proposal.submittedBy);
  const others = eligible.filter((o) => o.id !== chosen?.id);
  const send = async (what: "approve" | "reject" | "withdraw") => {
    const done = { approve: "Approved. The new fee is now in force everywhere.", reject: "Returned to the sender.", withdraw: "Proposal withdrawn. The current fee has not changed." }[what];
    const ok = await act({ action: `${prefix}_${what}`, proposalId: proposal.id, baseVersion: proposal.baseVersion, ...(what === "approve" ? (proposal.requiresSingleOfficerReason ? { singleOfficerReason: reason.trim() } : {}) : { reason: reason.trim() }) }, done);
    if (ok) { setAsk(""); setReason(""); }
  };
  const need = ask === "approve" ? 10 : 5;
  return <section className="fin-card fin-stack" style={{ borderLeft: "5px solid #C8A04A" }} aria-label={title}>
    <div className="fin-between"><h3>{title}</h3><span className="fin-tag" style={{ color: "#8A4B00" }}>Waiting for approval</span></div>
    <dl className="fin-stats" style={{ margin: 0 }}>
      <div><dt>Submitted by</dt><dd style={small}>{proposal.submittedBy}{proposal.submittedRole && <small style={{ display: "block", fontWeight: 400 }}>{roleText(proposal.submittedRole)}{proposal.submittedAt ? `, ${timeText(proposal.submittedAt)}` : ""}</small>}</dd></div>
      <div><dt>Approver</dt><dd style={small}>{chosen ? chosen.name : "Any officer listed here"}{chosen && <small style={{ display: "block", fontWeight: 400 }}>{roleText(chosen.role)}</small>}</dd></div>
      <div><dt>{chosen ? "Can also approve" : "Can approve"}</dt><dd style={small}>{others.length ? others.map((o) => <span key={o.id} style={{ display: "block" }}>{o.name} <small style={{ fontWeight: 400 }}>({roleText(o.role)})</small></span>) : chosen ? "No one else" : "No other officer account yet"}</dd></div>
    </dl>
    <div className="fin-scroll"><table className="fin-table"><thead><tr><th scope="col">Item</th><th scope="col">Now</th><th scope="col">After approval</th></tr></thead>
      <tbody>{rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td><strong>{b}</strong></td></tr>)}{!rows.length && <tr><td colSpan={3}>Same as the current fee.</td></tr>}</tbody></table></div>
    <p><b>Reason:</b> {proposal.reason || "Not written"}</p>
    {ask ? <div className="fin-stack">
      <label className="fin-field">{ask === "approve" ? "Why are you approving your own proposal?" : ask === "reject" ? "What should be corrected?" : "Why is it being withdrawn?"}<input autoFocus type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <div className="fin-row"><button type="button" className="fin-btn fin-main" disabled={busy || reason.trim().length < need} onClick={() => void send(ask)}>{busy ? "Saving…" : ask === "approve" ? "Approve" : ask === "reject" ? "Return proposal" : "Withdraw proposal"}</button><button type="button" className="fin-btn" onClick={() => setAsk("")}>Cancel</button></div>
    </div> : <div className="fin-row">
      {proposal.canApprove && <button type="button" className="fin-btn fin-main" disabled={busy} onClick={() => proposal.requiresSingleOfficerReason ? setAsk("approve") : void send("approve")}>Approve</button>}
      {proposal.canApprove && !proposal.own && <button type="button" className="fin-btn" disabled={busy} onClick={() => setAsk("reject")}>Return for correction</button>}
      {onEdit && <button type="button" className="fin-btn" disabled={busy} onClick={onEdit}>Edit proposal</button>}
      {(proposal.own || view.me.role === "super_admin") && <button type="button" className="fin-btn" disabled={busy} onClick={() => setAsk("withdraw")}>Withdraw</button>}
      {!proposal.canApprove && <span className="fin-muted">{proposal.own ? "You sent this proposal, so another officer must approve it." : "Only a Finance Secretary or Super Admin can approve it."}</span>}
    </div>}
  </section>;
}
const small = { fontSize: 16, overflowWrap: "anywhere" as const };

export function FeeHistory({ rows }: { rows: FeesView["history"] }) {
  return <details className="fin-card" open><summary>Fee history</summary>{!rows.length ? <p className="fin-empty">No fee changes yet.</p> : <ul className="fin-audit" style={{ marginTop: 10 }}>{rows.map((r) => <li key={r.id}>
    <div className="fin-between"><strong>{r.kind}: {r.decision}</strong><time dateTime={r.at}>{timeText(r.at)}</time></div>
    {r.changes.map((c) => <div key={c}>{c}</div>)}<div className="fin-muted">By {r.by || "Officer"}</div>{r.reason && <div><b>Reason:</b> {r.reason}</div>}</li>)}</ul>}
    <p style={{ marginTop: 10 }}><a href="/admin/finance#finance-audit">Open the full Finance audit trail</a></p></details>;
}

export function membershipRows(before: MembershipFee[], after: MembershipFee[], execBefore: number, execAfter: number, businessBefore: BusinessFee[], businessAfter: BusinessFee[], ratesBefore: PromoRate[] = [], ratesAfter: PromoRate[] = [], bazaarBefore?: BazaarTerms, bazaarAfter?: BazaarTerms): Array<[string, string, string]> {
  const text = (t?: MembershipFee) => (t ? `${t.fee}${t.active ? (t.onForm ? "" : ", office only") : ", archived"}` : "Not in the list");
  const rows: Array<[string, string, string]> = [];
  for (const t of after) {
    const old = before.find((x) => x.type === t.type);
    if (text(old) !== text(t)) rows.push([t.name, text(old), text(t)]);
    else if (old && old.name !== t.name) rows.push([old.name, "Name: " + old.name, "Name: " + t.name]);
    else if (old && (old.description !== t.description || old.eligibility !== t.eligibility)) rows.push([t.name, "Description", "Description updated"]);
  }
  if (execBefore !== execAfter) rows.push(["Executive Member contribution", `${rs(execBefore)} / year`, `${rs(execAfter)} / year`]);
  for (const b of businessAfter) {
    const old = businessBefore.find((x) => x.key === b.key), name = `Business: ${b.name}`;
    const prices = (x: BusinessFee) => `Member ${rs(x.memberAmount)}, non-member ${rs(x.amount)}${x.active ? "" : ", closed"}`;
    if (!old || prices(old) !== prices(b)) rows.push([name, old ? prices(old) : "Not in the list", prices(b)]);
    else if (old.name !== b.name) rows.push([`Business: ${old.name}`, "Name: " + old.name, "Name: " + b.name]);
    else if (old.benefits !== b.benefits || old.featured !== b.featured || old.homepage !== b.homepage || (b.social !== undefined && old.social !== b.social) || (b.approvedMark !== undefined && old.approvedMark !== b.approvedMark) || (b.coupons !== undefined && old.coupons !== b.coupons) || (b.stars !== undefined && old.stars !== b.stars) || old.items !== b.items || old.directory !== b.directory || JSON.stringify(Object.entries(old.promo).sort()) !== JSON.stringify(Object.entries(b.promo).sort())) rows.push([name, "Benefits", "Benefits updated"]);
  }
  for (const r of ratesAfter) {
    const old = ratesBefore.find((x) => x.key === r.key), text = (x?: PromoRate) => (!x ? "Not in the list" : `${x.amount ? `Member ${rs(x.memberAmount)}, non-member ${rs(x.amount)}` : "No price"}${x.active ? "" : ", closed"}`);
    if (text(old) !== text(r)) rows.push([`Promotion: ${r.name}`, text(old), text(r)]);
    else if (old && old.name !== r.name) rows.push([`Promotion: ${old.name}`, "Name: " + old.name, "Name: " + r.name]);
  }
  if (bazaarBefore && bazaarAfter) { const a = bazaarText(bazaarBefore), b = bazaarText(bazaarAfter); if (a.member !== b.member) rows.push(["Araian Bazaar: member", a.member, b.member]); if (a.other !== b.other) rows.push(["Araian Bazaar: non-member", a.other, b.other]); if (a.member === b.member && a.other === b.other && JSON.stringify(bazaarBefore) !== JSON.stringify(bazaarAfter)) rows.push(["Araian Bazaar", "Free listing", "Free listing changed"]); }
  return rows;
}
const WHO: Record<FreeScope, string> = { all: "everyone", members: "members only", non_members: "non-members only" };
export const freeText = (t: MatrimonialTerms) => t.freeOpen || (t.freeUntil && t.freeUntil >= today()) ? `Free for ${WHO[t.freeScope]}, ${t.freeFrom ? `from ${dateText(t.freeFrom)} ` : ""}${t.freeOpen ? "until further orders" : `until ${dateText(t.freeUntil)}`}` : "Normal fee";
export const STAGES: Record<Stage, string> = {
  contact_closure: "Before contacts are shared and the file is closed (recommended)",
  office_processing: "Before the office approves the profile",
  document_review: "Before the office checks the documents",
};
export function matrimonialRows(a: MatrimonialTerms, b: MatrimonialTerms): Array<[string, string, string]> {
  const need = (t: MatrimonialTerms) => (t.mandatoryAdvance ? STAGES[t.advanceStage].replace(" (recommended)", "") : "Nothing waits for payment");
  return ([["Member fee", rs(a.member), rs(b.member)], ["Non-member fee", rs(a.nonMember), rs(b.nonMember)], ["Free service", freeText(a), freeText(b)], ["Payment needed", need(a), need(b)]] as Array<[string, string, string]>).filter(([, x, y]) => x !== y);
}
