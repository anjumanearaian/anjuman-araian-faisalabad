// GOV-03/06: the family says how the search ended and rates the Anjuman's service. No person is ever rated.
import { useState } from "react";
import { apiClient } from "../../lib/apiClient";
const GREEN = "#1a4d2e";
export function Stars({ value }: { value: number }) { return <span role="img" aria-label={`${value} out of 5 stars`} style={{ color: "#b07d12", fontSize: 20, letterSpacing: 2 }}>{"★".repeat(value)}<span style={{ color: "#b9c4bc" }}>{"★".repeat(5 - value)}</span></span>; }
const RESULTS = [["married_anjuman", "Marriage through the Anjuman · انجمن کے ذریعے شادی ہو گئی"], ["married_other", "Marriage from another source · کسی اور ذریعے سے شادی ہو گئی"], ["stop_searching", "We are no longer looking · اب رشتہ نہیں دیکھ رہے"]];

export function OutcomeForm({ id, closed = false, source, onSaved }: { id: string; closed?: boolean; source?: string | null; onSaved: () => void }) {
  const [open, setOpen] = useState(closed), [result, setResult] = useState(closed ? source === "anjuman" ? "married_anjuman" : source === "other" ? "married_other" : "" : ""), [rating, setRating] = useState(0), [comment, setComment] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [accepted, setAccepted] = useState(false);
  const ready = accepted && result && (result !== "married_anjuman" || rating > 0);
  async function save() {
    setBusy(true); setError("");
    try { await apiClient("/matrimonial/mine/" + encodeURIComponent(id) + "/outcome", { method: "POST", body: JSON.stringify({ accepted, result, ...(rating ? { rating } : {}), ...(comment.trim() ? { comment: comment.trim() } : {}) }) }); onSaved(); }
    catch (e: any) { setError(e?.message || "Could not save. Please try again."); setBusy(false); }
  }
  if (!open) return <button type="button" style={{ ...btn, background: "white", color: GREEN, border: `1px solid ${GREEN}`, marginTop: 12 }} onClick={() => setOpen(true)}>Marriage done or stop search · شادی ہو گئی یا تلاش بند کریں</button>;
  return <section style={{ border: "1px solid #b9cfc1", background: "#fbfdfb", borderRadius: 11, padding: 16, marginTop: 12 }}>
    <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>{closed ? "Rate our service · ہماری سروس کیسی لگی؟" : "How did it end? · نتیجہ کیا ہوا؟"}</h3>
    {!closed && <p lang="ur" dir="rtl" style={{ fontSize: 18, lineHeight: 1.9, margin: "6px 0" }}>یہ بتانے پر آپ کی فائل فوراً چھپا دی جائے گی، اور دفتر آپ سے تصدیق کر کے اسے بند کر دے گا۔</p>}
    <fieldset style={{ border: 0, padding: 0, margin: "8px 0", minWidth: 0 }}><legend className="sr-only">Result</legend>{RESULTS.map(([v, l]) => <label key={v} style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 4px", minHeight: 48, boxSizing: "border-box", fontSize: 16, lineHeight: 1.6, cursor: "pointer" }}><input type="radio" name={"result-" + id} style={{ width: 22, height: 22, flexShrink: 0 }} checked={result === v} onChange={() => setResult(v)}/>{l}</label>)}</fieldset>
    <div role="radiogroup" aria-label="Rate the Anjuman's service" style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}><span style={{ fontSize: 16, fontWeight: 700, color: GREEN, width: "100%" }}>Your rating for the Anjuman{result === "married_anjuman" ? " *" : " (optional)"} · انجمن کی ریٹنگ</span>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} style={{ width: 48, height: 48, border: 0, background: "none", fontSize: 34, lineHeight: 1, color: n <= rating ? "#b07d12" : "#b9c4bc", cursor: "pointer", padding: 0 }}>★</button>)}</div>
    <label style={{ display: "block", fontSize: 16, fontWeight: 700, color: GREEN, marginTop: 10 }}>Your words (optional) · اپنی رائے<textarea rows={3} maxLength={500} style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 5, border: "1px solid #8fa698", borderRadius: 9, padding: 12, fontSize: 16, fontWeight: 400 }} value={comment} onChange={e => setComment(e.target.value)}/></label>
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", border: "1px solid #b9cfc1", borderRadius: 9, padding: 12, marginTop: 12, fontSize: 16, lineHeight: 1.6, cursor: "pointer" }}><input type="checkbox" style={{ width: 24, height: 24, flexShrink: 0 }} checked={accepted} onChange={e => setAccepted(e.target.checked)}/><span>I understand that the Anjuman only connected the families. The marriage and everything after it are private matters of the two families, and the Anjuman is not responsible for them.<span lang="ur" dir="rtl" style={{ display: "block", fontSize: 18, lineHeight: 1.9 }}>میں سمجھتا / سمجھتی ہوں کہ انجمن نے صرف خاندانوں کا رابطہ کروایا۔ شادی اور بعد کے تمام معاملات دونوں خاندانوں کے نجی ہیں اور انجمن ان کی ذمہ دار نہیں۔</span></span></label>
    {error && <p role="alert" style={{ color: "#a31515", fontSize: 16 }}>{error}</p>}
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}><button type="button" disabled={busy || !ready} style={{ ...btn, opacity: busy || !ready ? .5 : 1 }} onClick={() => void save()}>Send to office · دفتر کو بھیجیں</button>{!closed && <button type="button" style={{ ...btn, background: "white", color: GREEN, border: "1px solid #8fa698" }} onClick={() => setOpen(false)}>Cancel</button>}</div>
  </section>;
}
const btn: React.CSSProperties = { border: 0, borderRadius: 9, background: GREEN, color: "white", padding: "11px 16px", minHeight: 48, fontSize: 16, fontWeight: 800, cursor: "pointer" };
