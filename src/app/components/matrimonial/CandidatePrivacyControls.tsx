import { useState } from "react";
import { apiClient } from "../../lib/apiClient";

// AEA-MAT-04 / Matrimonial 2.0 §5, §22, §23. Candidate-side controls. Never conditional on payment.
const GREEN = "#1a4a2e";
export function CandidatePrivacyControls({ id, visible, canResume = false, onChanged }: { id: string; visible: boolean; canResume?: boolean; onChanged?: () => void }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  async function run(action: "pause" | "withdraw" | "resume") {
    const text = action === "resume" ? "Show this profile again?" : action === "pause"
      ? "Pause this profile? It will be hidden from matching and sharing straight away. You can show it again at any time."
      : "Withdraw consent? Your profile will be hidden, sharing permissions are switched off and any photo/contact access already given is locked. This does not depend on any fee.";
    if (!window.confirm(text)) return;
    setBusy(true); setMsg("");
    try { const r = await apiClient<{ message: string }>("/matrimonial/mine/" + encodeURIComponent(id) + "/visibility", { method: "POST", body: JSON.stringify({ action }) }); setMsg(r.message); onChanged?.(); }
    catch (e: any) { setMsg(e?.message || "Could not update. Please try again or contact the office."); }
    finally { setBusy(false); }
  }
  return <details style={{ marginTop: 12, background: "#fbfaf7", border: "1px solid #ece6da", borderRadius: 10, padding: "8px 12px" }}>
    <summary style={{ cursor: "pointer", color: GREEN, fontWeight: 800, fontSize: 15, padding: "6px 0" }}>Privacy controls · رازداری کے اختیارات</summary>
    <p style={{ fontSize: 15, lineHeight: 1.7, color: "#555" }}>You stay in control of your information. These options work at any time, whether or not a fee is outstanding.</p>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {canResume && !visible ? <button type="button" disabled={busy} onClick={() => run("resume")} style={btn(GREEN)}>Show profile again · دوبارہ دکھائیں</button> : <button type="button" disabled={busy || !visible} onClick={() => run("pause")} style={btn("#92400e")}>Hide profile · پروفائل چھپائیں</button>}
      <button type="button" disabled={busy} onClick={() => run("withdraw")} style={btn("#991b1b")}>Withdraw consent · رضامندی واپس لیں</button>
    </div>
    {!visible && <p style={{ fontSize: 14, color: "#666" }}>This profile is currently not shown for matching.</p>}
    {msg && <p role="status" style={{ fontSize: 15, color: GREEN }}>{msg}</p>}
  </details>;
}

const CATEGORIES: [string, string][] = [["harassment", "Harassment or pressure · ہراسانی"], ["impersonation", "Someone is pretending to be another person · جعلی شناخت"], ["fake_profile", "Fake or misleading profile · جعلی پروفائل"], ["misuse_of_information", "My information was misused or shared · معلومات کا غلط استعمال"], ["coercion", "Forced or unwilling marriage concern · زبردستی"], ["asking_money", "Someone asked me for money · کسی نے پیسے مانگے"], ["payment", "Payment or fee problem · فیس کا مسئلہ"], ["other", "Other · دیگر"]];
export function ReportConcern({ about = "" }: { about?: string }) {
  const [open, setOpen] = useState(false), [category, setCategory] = useState("harassment"), [code, setCode] = useState(about), [details, setDetails] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { const r = await apiClient<{ message: string }>("/matrimonial/concerns", { method: "POST", body: JSON.stringify({ category, details, ...(code.trim() ? { aboutProfileCode: code.trim() } : {}) }) }); setMsg(r.message); setDetails(""); setCode(about); setOpen(false); }
    catch (err: any) { setMsg(err?.message || "Could not submit. Please contact the office directly."); }
    finally { setBusy(false); }
  }
  return <details style={{ background: "white", border: "1px solid #cfdcd3", borderRadius: 12, padding: "6px 16px", marginTop: 18 }}>
    <summary style={{ cursor: "pointer", color: GREEN, fontWeight: 700, fontSize: 16, minHeight: 44, display: "flex", alignItems: "center" }}>{about ? "Report this profile · اس پروفائل کی شکایت" : "Need help or want to complain about someone? · کسی کی شکایت کرنی ہے؟"}</summary>
    <p style={{ fontSize: 16, lineHeight: 1.7, color: "#2f3d35", margin: "6px 0 10px" }}>Tell the office if someone troubles you, sends wrong messages, or uses a fake profile. Only the office reads it. In an emergency, call 15.</p>
    {!open ? <button type="button" onClick={() => setOpen(true)} style={btn("#991b1b")}>Report a concern</button> :
      <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
        <label style={lbl}>What happened?<select style={inp} value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label style={lbl}>Profile code involved (optional)<input style={inp} placeholder="AAF-MAT-XXXXXXXX" value={code} onChange={e => setCode(e.target.value)} /></label>
        <label style={lbl}>Details (at least 20 characters)<textarea style={{ ...inp, minHeight: 110 }} required minLength={20} maxLength={2000} value={details} onChange={e => setDetails(e.target.value)} /></label>
        <div style={{ display: "flex", gap: 8 }}><button type="submit" disabled={busy} style={btn("#991b1b")}>{busy ? "Sending…" : "Submit confidentially"}</button><button type="button" onClick={() => setOpen(false)} style={btn("#6b7280")}>Cancel</button></div>
      </form>}
    {msg && <p role="status" style={{ fontSize: 15, color: GREEN }}>{msg}</p>}
  </details>;
}
const btn = (bg: string): React.CSSProperties => ({ background: bg, color: "white", border: 0, borderRadius: 8, padding: "10px 14px", minHeight: 44, fontWeight: 700, fontSize: 15, cursor: "pointer" });
const lbl: React.CSSProperties = { display: "grid", gap: 6, fontSize: 15, fontWeight: 700, color: GREEN };
const inp: React.CSSProperties = { fontSize: 16, padding: 10, borderRadius: 8, border: "1px solid #ccd8cf", minHeight: 44, fontWeight: 400 };
