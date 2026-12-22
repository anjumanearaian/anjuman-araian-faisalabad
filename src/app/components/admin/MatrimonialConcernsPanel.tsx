import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";

// AEA-MAT-04 / Matrimonial 2.0 §22. Confidential concern review for authorised matrimonial staff.
type Concern = { ref: string; category: string; aboutProfileCode?: string | null; details: string; state: string; createdAt: string; history: { state: string; note: string; role: string; at: string }[] };
const STATES: [string, string][] = [["under_review", "Under review"], ["action_taken", "Action taken"], ["resolved", "Resolved"], ["dismissed", "Dismissed"]];
const GREEN = "#1a4a2e";
export function MatrimonialConcernsPanel() {
  const [list, setList] = useState<Concern[] | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState("");
  const load = () => apiClient<{ concerns: Concern[] }>("/matrimonial/concerns", { cache: "no-store" }).then(r => setList(r.concerns)).catch(e => setError(e?.message || "Unavailable"));
  useEffect(() => { void load(); }, []);
  async function update(ref: string, state: string) {
    const note = window.prompt("Record a note for this decision (at least 5 characters):");
    if (!note || note.trim().length < 5) return;
    setBusy(ref);
    try { await apiClient("/matrimonial/concerns/" + encodeURIComponent(ref), { method: "PATCH", body: JSON.stringify({ state, note }) }); await load(); }
    catch (e: any) { setError(e?.message || "Update failed"); }
    finally { setBusy(""); }
  }
  if (error) return <section style={card}><p role="alert" style={{ color: "#b91c1c", fontSize: 15 }}>{error}</p></section>;
  if (!list) return <section style={card}><p style={{ fontSize: 15 }}>Loading concerns…</p></section>;
  const open = list.filter(c => !["resolved", "dismissed"].includes(c.state)).length;
  return <section style={card}>
    <h2 style={{ color: GREEN, marginTop: 0, fontSize: 22 }}>Concerns & safeguarding · شکایات</h2>
    <p style={{ fontSize: 15, color: "#555" }}>{open} open of {list.length}. Details are confidential: do not copy them outside this workspace. Every action is recorded.</p>
    {list.length === 0 ? <p style={{ fontSize: 16 }}>No concerns have been reported.</p> : list.map(c => <article key={c.ref} style={{ border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><strong style={{ fontSize: 16 }}>{c.ref} · {c.category.replace(/_/g, " ")}</strong><span style={{ fontSize: 14, fontWeight: 800, color: ["resolved", "dismissed"].includes(c.state) ? "#166534" : "#92400e" }}>{c.state.replace(/_/g, " ")}</span></div>
      <div style={{ fontSize: 14, color: "#666" }}>{new Date(c.createdAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}{c.aboutProfileCode ? " · about " + c.aboutProfileCode : ""}</div>
      <p style={{ fontSize: 15, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{c.details}</p>
      {c.history.map((h, i) => <div key={i} style={{ fontSize: 14, color: "#555", borderTop: "1px dashed #eee", paddingTop: 4 }}>{new Date(h.at).toLocaleDateString("en-GB")} · {h.state.replace(/_/g, " ")} ({h.role}): {h.note}</div>)}
      {!["resolved", "dismissed"].includes(c.state) && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>{STATES.filter(([s]) => s !== c.state).map(([s, l]) => <button key={s} type="button" disabled={busy === c.ref} onClick={() => update(c.ref, s)} style={{ minHeight: 44, padding: "8px 12px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{l}</button>)}</div>}
    </article>)}
  </section>;
}
const card: React.CSSProperties = { background: "white", border: "1px solid #e9e3da", borderRadius: 14, padding: 20, marginBottom: 18 };
