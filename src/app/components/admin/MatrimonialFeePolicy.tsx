// GOV-03/04/09: matrimonial fee. Normal fees are never overwritten by a free period, so they return by themselves when it ends.
import { useEffect, useState } from "react";
import { matrimonialQuote, freeScheduled } from "../../../../backend/lib/matrimonialBaselinePolicy";
import { Notice } from "./finance/shared";
import { dateText, freeText, matrimonialRows, ProposalCard, rs, STAGES, SubmitBox, today, type Act, type FeesView, type FreeScope, type MatrimonialTerms, type Stage } from "./fees/shared";

type Mode = "normal" | "dates" | "open";
export function MatrimonialFeePolicy({ view, busy, act, canEdit }: { view: FeesView; busy: boolean; act: Act; canEdit: boolean }) {
  const { active, pending, available } = view.matrimonial;
  const [mode, setMode] = useState<Mode>("normal"), [member, setMember] = useState(""), [nonMember, setNonMember] = useState(""), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [freeScope, setFreeScope] = useState<FreeScope>("members"), [mandatoryAdvance, setMandatory] = useState(false), [advanceStage, setStage] = useState<Stage>("contact_closure"), [problem, setProblem] = useState("");
  function fill(t: MatrimonialTerms) {
    const live = t.freeOpen || Boolean(t.freeUntil && t.freeUntil >= today());
    setMode(!live ? "normal" : t.freeOpen ? "open" : "dates"); setMember(String(t.member)); setNonMember(String(t.nonMember));
    setFrom(live ? t.freeFrom || "" : ""); setTo(live ? t.freeUntil || "" : ""); setFreeScope(live ? t.freeScope : "members"); setMandatory(t.mandatoryAdvance);
    // The stage matters only when payment is compulsory; the owner's rule (free until contacts are shared) is offered first.
    setStage(t.mandatoryAdvance ? t.advanceStage : "contact_closure"); setProblem("");
  }
  useEffect(() => { fill(active); }, [active.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const next: MatrimonialTerms = { member: Number(member), nonMember: Number(nonMember), freeFrom: mode === "normal" ? null : from || null, freeUntil: mode === "dates" ? to || null : null, freeOpen: mode === "open", freeScope: mode === "normal" ? active.freeScope : freeScope, mandatoryAdvance, advanceStage: mandatoryAdvance ? advanceStage : active.advanceStage };
  const changes = matrimonialRows(active, next), whole = (v: string) => /^\d+$/.test(v), ready = whole(member) && whole(nonMember) && (mode !== "dates" || Boolean(to));
  const running = active.freeNow, scheduled = freeScheduled(active);
  const quote = (t: MatrimonialTerms, isMember: boolean, day = today()) => rs(matrimonialQuote(t, isMember, day).fee);
  async function submit(reason: string, assignedTo: string | null, applyNow: boolean) {
    if (!whole(member) || !whole(nonMember)) return setProblem("Write both fees as whole rupees. Use 0 for free.");
    if (mode === "dates" && (!to || to < today())) return setProblem("Choose the last free day, today or later.");
    if (mode === "dates" && from && from > to) return setProblem("The last free day must be on or after the first day.");
    if (from && from < today() && from !== active.freeFrom && mode !== "normal") return setProblem("The first free day cannot be in the past.");
    setProblem("");
    await act({ action: "matrimonial_fee_propose", ...next, reason, baseVersion: active.version, assignedTo, applyNow }, "Sent for approval.");
  }
  const choice = (value: Mode, title: string, text: string) => <label className="fin-row" style={{ flexWrap: "nowrap", alignItems: "flex-start", border: `1px solid ${mode === value ? "#103E30" : "#D9DFD9"}`, background: mode === value ? "#EAF1EC" : "#fff", borderRadius: 10, padding: 12, cursor: "pointer" }}><input type="radio" name="matrimonial-mode" checked={mode === value} onChange={() => setMode(value)} style={{ width: 20, minHeight: 20, marginTop: 2, flex: "none" }} /><span><strong>{title}</strong><span className="fin-muted" style={{ display: "block" }}>{text}</span></span></label>;
  if (!available) return <Notice kind="error">The matrimonial fee record is not available. The normal fees stay in force.</Notice>;
  return <div className="fin-stack">
    {pending && <ProposalCard title="Matrimonial fee proposal" view={view} proposal={pending} prefix="matrimonial_fee" busy={busy} act={act} rows={matrimonialRows(active, pending)} onEdit={canEdit ? () => { fill(pending); document.getElementById("matrimonial-fee-form")?.scrollIntoView({ behavior: "smooth", block: "start" }); } : undefined} />}
    <section className="fin-card fin-stack" id="matrimonial-fee-form" style={{ scrollMarginTop: 90 }}>
      <h3>Matrimonial fee</h3>
      <dl className="fin-stats" style={{ margin: 0 }}><div><dt>Member pays today</dt><dd>{quote(active, true)}</dd></div><div><dt>Non-member pays today</dt><dd>{quote(active, false)}</dd></div><div><dt>Normal fee</dt><dd style={{ fontSize: 16 }}>{rs(active.member)} / {rs(active.nonMember)}</dd></div></dl>
      {(running || scheduled) && <Notice kind="info">{scheduled ? "Approved, starts later: " : ""}{freeText(active)}. {active.freeOpen ? "" : "The normal fee returns by itself after that."}</Notice>}
      {canEdit && <>
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))" }}>
          {([["Member", "The candidate or guardian is an approved Anjuman member.", member, setMember], ["Non-member", "Everyone else.", nonMember, setNonMember]] as const).map(([name, who, value, set]) => <div key={name} style={{ border: "1px solid #D9DFD9", borderRadius: 10, padding: 14 }}><label className="fin-field">{name} fee (Rs.)<input type="number" min={0} step={1} inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} /></label><p className="fin-muted" style={{ marginTop: 6 }}>{who} {Number(value) === 0 && value !== "" ? "Now set to free." : "Write 0 for free."}</p></div>)}
        </div>
        <details open={mode !== "normal" || undefined}><summary style={{ cursor: "pointer", fontWeight: 700, minHeight: 44, display: "flex", alignItems: "center" }}>Make it free for some time (optional)</summary>
          <div className="fin-stack" style={{ paddingTop: 10 }}>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))" }} role="radiogroup" aria-label="Free period">
              {choice("normal", "No free period", running || scheduled ? "Ends the free period." : "The two fees above apply.")}
              {choice("dates", "Free for some time", "Choose the dates. The normal fee returns by itself.")}
              {choice("open", "Free until further orders", "Stays free until you change it.")}
            </div>
            {mode !== "normal" && <><div className="fin-filters">
              <label className="fin-field">Free for<select value={freeScope} onChange={(e) => setFreeScope(e.target.value as FreeScope)}><option value="members">Members only</option><option value="non_members">Non-members only</option><option value="all">Everyone</option></select></label>
              <label className="fin-field">First free day<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              {mode === "dates" && <label className="fin-field">Last free day<input type="date" min={today()} value={to} onChange={(e) => setTo(e.target.value)} /></label>}
            </div>{!from && <p className="fin-muted">If the first day is empty, the free period starts at once.</p>}</>}
          </div></details>
        <label className="fin-row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><input type="checkbox" checked={mandatoryAdvance} onChange={(e) => setMandatory(e.target.checked)} style={{ flex: "none" }} /><span><strong>Payment is compulsory</strong><span className="fin-muted" style={{ display: "block" }}>{mandatoryAdvance ? "A file with a fee waits until Finance has checked the payment." : "Now off: the office can approve a file and share contacts before the fee is paid."}</span></span></label>
        {mandatoryAdvance && <label className="fin-field">When must it be paid?<select value={advanceStage} onChange={(e) => setStage(e.target.value as Stage)}>{(Object.keys(STAGES) as Stage[]).map((s) => <option key={s} value={s}>{STAGES[s]}</option>)}</select></label>}
        {ready && changes.length > 0 && <SubmitBox view={view} busy={busy} onSubmit={(r, a, now) => void submit(r, a, now)} note={pending ? "This replaces the proposal that is waiting now. Fees already given to a case do not change." : "Fees already given to a case do not change."}>
          <div><strong>{view.me.canApplyNow ? "After saving" : "After approval"}</strong><p>{mode === "normal" ? "" : `${from && from > today() ? `From ${dateText(from)}` : "During the free period"}: `}member <strong>{quote(next, true, from > today() ? from : today())}</strong>, non-member <strong>{quote(next, false, from > today() ? from : today())}</strong>.{mode === "dates" && to ? ` From the day after ${dateText(to)}: member ${rs(next.member)}, non-member ${rs(next.nonMember)}.` : ""}</p></div>
          <div><button type="button" className="fin-btn" onClick={() => fill(active)}>Undo changes</button></div>
        </SubmitBox>}
        {problem && <Notice kind="error">{problem}</Notice>}
      </>}
    </section>
  </div>;
}
