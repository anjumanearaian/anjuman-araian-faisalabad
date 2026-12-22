import { useState } from "react";
import { apiClient } from "../../lib/apiClient";

// AEA-MAT-04 / Matrimonial 2.0 §11. Evidence-based reference outcomes; no subjective ratings of people.
const OUTCOMES: [string, string][] = [["verified", "Verified · تصدیق شدہ"], ["partially_verified", "Partially verified · جزوی"], ["unable_to_verify", "Unable to verify · ممکن نہیں"], ["discrepancy_identified", "Discrepancy identified · تضاد"]];
export function ReferenceCheckPanel({ profileId, updatedAt, references }: { profileId: string; updatedAt: string; references: any[] }) {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function record(index: number, outcome: string) {
    if (!window.confirm("Confirm the candidate consented to contacting this reference, and that you completed the check?")) return;
    const note = window.prompt("What was checked and found? (at least 5 characters; facts only)");
    if (!note || note.trim().length < 5) return;
    setBusy(true); setMsg("");
    try { await apiClient("/matrimonial/" + encodeURIComponent(profileId) + "/references/" + index + "/check", { method: "POST", body: JSON.stringify({ outcome, note, consentConfirmed: true, expectedUpdatedAt: updatedAt }) }); window.location.reload(); }
    catch (e: any) { setMsg(e?.message || "Could not record the check."); setBusy(false); }
  }
  if (!references.length) return null;
  return <div className="print-actions" style={{ maxWidth: 900, margin: "10px auto", background: "white", padding: "10px 0", borderRadius: 8 }}>
    <b style={{ fontSize: 16 }}>Reference checks · ریفرنس کی جانچ</b>
    <p style={{ fontSize: 16, color: "#555" }}>Record only what was checked. Outcomes describe the evidence, never a person's worth.</p>
    {references.map((r, i) => <div key={i} style={{ borderTop: "1px solid #eee", padding: "8px 0" }}>
      <div style={{ fontSize: 15 }}><b>Reference {i + 1}</b> · {r.name} · current: <b>{String(r.verificationStatus || "unverified").replace(/_/g, " ")}</b>{r.verifiedAt ? " (" + new Date(r.verifiedAt).toLocaleDateString("en-GB") + ")" : ""}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>{OUTCOMES.map(([v, l]) => <button key={v} type="button" disabled={busy} onClick={() => record(i, v)} style={{ minHeight: 46, padding: "6px 10px", borderRadius: 7, border: "1px solid #1a4a2e", background: r.verificationStatus === v ? "#1a4a2e" : "white", color: r.verificationStatus === v ? "white" : "#1a4a2e", fontSize: 16, cursor: "pointer" }}>{l}</button>)}</div>
    </div>)}
    {msg && <p role="alert" style={{ color: "#b91c1c" }}>{msg}</p>}
  </div>;
}
