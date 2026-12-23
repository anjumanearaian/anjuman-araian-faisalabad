import { useState } from "react";
import { apiClient } from "../../lib/apiClient";

// AEA-MAT-04 / Matrimonial 2.0 §11. Evidence-based reference outcomes; no subjective ratings of people.
// The office chooses what was found from a list. Writing is needed only for "Other".
const OTHER = "Other · کوئی اور بات";
export const REFERENCE_CHOICES: { value: string; label: string; findings: string[] }[] = [
  { value: "verified", label: "Verified · تصدیق شدہ", findings: ["Knows the family and confirms the details · خاندان کو جانتے ہیں، معلومات درست بتائیں", "Knows the candidate and confirms the details · امیدوار کو جانتے ہیں، معلومات درست بتائیں", "Relative of the family, confirms the details · رشتہ دار ہیں، معلومات درست بتائیں", OTHER] },
  { value: "partially_verified", label: "Partly verified · کچھ تصدیق", findings: ["Knows the family but not all details · خاندان کو جانتے ہیں، ساری باتیں معلوم نہیں", "Confirms the city and family only · صرف شہر اور خاندان کی تصدیق کی", "Confirms education or work only · صرف تعلیم یا کام کی تصدیق کی", OTHER] },
  { value: "unable_to_verify", label: "Could not verify · تصدیق نہیں ہو سکی", findings: ["No answer · فون نہیں اٹھایا", "Number is off or wrong · نمبر بند یا غلط ہے", "Did not want to talk · بات نہیں کرنا چاہتے", "Does not know the family · خاندان کو نہیں جانتے", OTHER] },
  { value: "discrepancy_identified", label: "Details differ · معلومات میں فرق", findings: ["Age is different · عمر مختلف بتائی", "Marital status is different · ازدواجی حیثیت مختلف بتائی", "Education or work is different · تعلیم یا کام مختلف بتایا", "City or address is different · شہر یا پتہ مختلف بتایا", OTHER] },
];
const GREEN = "#1a4d2e";
export function ReferenceCheckPanel({ profileId, updatedAt, references, closed = false }: { profileId: string; updatedAt: string; references: any[]; closed?: boolean }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [open, setOpen] = useState<{ index: number; outcome: string } | null>(null);
  const [finding, setFinding] = useState(""), [other, setOther] = useState(""), [agreed, setAgreed] = useState(false);
  const pick = (index: number, outcome: string) => { setOpen({ index, outcome }); setFinding(""); setOther(""); setMsg(""); };
  const note = finding === OTHER ? other.trim() : finding, ready = agreed && note.length >= 5;
  async function save() {
    if (!open || !ready) return;
    setBusy(true); setMsg("");
    try { await apiClient("/matrimonial/" + encodeURIComponent(profileId) + "/references/" + open.index + "/check", { method: "POST", body: JSON.stringify({ outcome: open.outcome, note, consentConfirmed: true, expectedUpdatedAt: updatedAt }) }); window.location.reload(); }
    catch (e: any) { setMsg(e?.message || "Could not save. Please try again. · محفوظ نہیں ہوا، دوبارہ کوشش کریں۔"); setBusy(false); }
  }
  if (!references.length) return null;
  return <div className="print-actions" style={{ maxWidth: 900, margin: "10px auto", background: "white", padding: "10px 0", borderRadius: 8 }}>
    <b style={{ fontSize: 17 }}>Reference checks · حوالہ جات کی جانچ</b>
    {closed ? <p role="status" style={{ fontSize: 16, lineHeight: 1.8, color: "#33463a" }}>This file is closed, so no check is needed. · یہ فائل بند ہے، اس لیے جانچ کی ضرورت نہیں۔</p>
      : <p style={{ fontSize: 16, lineHeight: 1.8, color: "#33463a" }}>Not required. If you called, choose the result. · لازمی نہیں۔ اگر فون کیا ہو تو نتیجہ منتخب کریں۔</p>}
    {references.map((r, i) => <div key={i} style={{ borderTop: "1px solid #dfe8e2", padding: "10px 0" }}>
      <div style={{ fontSize: 16 }}><b>Reference {i + 1}</b> · {r.name} · <b>{REFERENCE_CHOICES.find(c => c.value === r.verificationStatus)?.label || "Not checked · جانچ نہیں ہوئی"}</b>{r.verifiedAt ? " (" + new Date(r.verifiedAt).toLocaleDateString("en-GB") + ")" : ""}</div>
      {r.verificationNote && <div style={{ fontSize: 16, color: "#33463a", overflowWrap: "anywhere" }}>{r.verificationNote}</div>}
      {!closed && <div role="group" aria-label={`Result for reference ${i + 1}`} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>{REFERENCE_CHOICES.map(c => { const on = open?.index === i && open.outcome === c.value; return <button key={c.value} type="button" aria-pressed={on} disabled={busy} onClick={() => pick(i, c.value)} style={{ minHeight: 48, padding: "8px 12px", borderRadius: 8, border: `1px solid ${GREEN}`, background: on ? GREEN : "white", color: on ? "white" : GREEN, fontSize: 16, fontWeight: 700, cursor: "pointer" }}>{c.label}</button>; })}</div>}
      {!closed && open?.index === i && <fieldset style={{ border: "2px solid #9cc7ac", background: "#f3faf5", borderRadius: 11, padding: "10px 14px", margin: "12px 0 0", minWidth: 0 }}><legend style={{ fontSize: 17, fontWeight: 700, color: GREEN, padding: "0 6px" }}>What did you find? · کیا معلوم ہوا؟</legend>
        {REFERENCE_CHOICES.find(c => c.value === open.outcome)!.findings.map(f => <label key={f} style={row}><input type="radio" name={"finding-" + i} checked={finding === f} onChange={() => setFinding(f)} style={mark}/>{f}</label>)}
        {finding === OTHER && <textarea aria-label="Write what you found" rows={2} maxLength={1000} value={other} onChange={e => setOther(e.target.value)} style={{ width: "100%", boxSizing: "border-box", fontSize: 17, border: "1px solid #8fa698", borderRadius: 9, padding: 10 }}/>}
        <label style={{ ...row, borderTop: "1px solid #c4dccd", marginTop: 6, paddingTop: 10 }}><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} style={mark}/>I contacted or tried to contact this person, and the candidate had allowed it. · میں نے رابطہ کیا یا کوشش کی، اور امیدوار کی اجازت تھی۔</label>
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 8 }}><button type="button" disabled={busy || !ready} onClick={() => void save()} style={{ minHeight: 48, padding: "10px 20px", borderRadius: 8, border: 0, background: GREEN, color: "white", fontSize: 16, fontWeight: 800, opacity: busy || !ready ? .5 : 1, cursor: "pointer" }}>{busy ? "Saving…" : "Save · محفوظ کریں"}</button><button type="button" disabled={busy} onClick={() => setOpen(null)} style={{ minHeight: 48, padding: "10px 16px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, fontSize: 16, fontWeight: 700, cursor: "pointer" }}>Cancel · رہنے دیں</button></div>
      </fieldset>}
    </div>)}
    {msg && <p role="alert" style={{ color: "#8f1d12", fontSize: 16 }}>{msg}</p>}
  </div>;
}
const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 16, lineHeight: 1.6, color: "#1f2b24", cursor: "pointer" };
const mark: React.CSSProperties = { width: 21, height: 21, flexShrink: 0 };
