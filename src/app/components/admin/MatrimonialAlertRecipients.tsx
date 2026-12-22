// AEA-MAT-03 / GOV-03/09: who receives rishta alerts (new profile + ready to share). Super Admin edits; others view.
import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { useAdmin } from "../../context/AdminContext";

type R = { name: string; email: string; phone: string };
const GREEN = "#1a4a2e";
const input: React.CSSProperties = { width: "100%", minHeight: 42, border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 10px", fontSize: 15, boxSizing: "border-box" };
export function MatrimonialAlertRecipients() {
  const { role } = useAdmin();
  const edit = role === "super_admin";
  const [rows, setRows] = useState<R[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { apiClient<{ recipients: Array<{ name: string; email: string | null; phone: string | null }> }>("/matrimonial/alert-recipients", { cache: "no-store" })
    .then((d) => setRows(d.recipients.map((r) => ({ name: r.name, email: r.email || "", phone: r.phone || "" })))).catch((e) => setMsg(e?.message || "Unavailable")); }, []);
  const set = (i: number, k: keyof R, v: string) => setRows((r) => r.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const save = async () => {
    setBusy(true); setMsg("");
    try {
      const d = await apiClient<{ recipients: any[] }>("/matrimonial/alert-recipients", { method: "PUT", body: JSON.stringify({ recipients: rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), email: r.email.trim() || null, phone: r.phone.trim() || null })) }) });
      setRows(d.recipients.map((r: any) => ({ name: r.name, email: r.email || "", phone: r.phone || "" }))); setMsg("✓ Saved. New profiles and ready-to-share profiles will be emailed to these people.");
    } catch (e: any) { setMsg(e?.message || "Could not save."); } finally { setBusy(false); }
  };
  return <section style={{ background: "#fff", border: "1px solid #e3e8e4", borderRadius: 14, padding: 18, marginBottom: 16 }}>
    <h2 style={{ color: GREEN, marginTop: 0, fontSize: 20 }}>Alert recipients · اطلاع کن کو جائے</h2>
    <p style={{ fontSize: 14.5, color: "#555", lineHeight: 1.6, marginTop: 0 }}>Up to 5 people (e.g. Admin, General Secretary, Matrimonial Manager). They receive an email when a <b>new profile</b> is submitted (code, age, city, education — never name, phone, CNIC or photo), and again when a profile is <b>approved and allowed for group sharing</b>, with the ready WhatsApp group message. The office email always receives a copy.</p>
    <div style={{ display: "grid", gap: 10 }}>
      {rows.map((r, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr)) auto", gap: 8, alignItems: "center" }}>
        <input aria-label="Name" placeholder="Name / post, e.g. General Secretary" value={r.name} disabled={!edit} onChange={(e) => set(i, "name", e.target.value)} style={input} />
        <input aria-label="Email" type="email" placeholder="Email" value={r.email} disabled={!edit} onChange={(e) => set(i, "email", e.target.value)} style={input} />
        <input aria-label="WhatsApp" placeholder="WhatsApp, e.g. 0300 1234567" value={r.phone} disabled={!edit} onChange={(e) => set(i, "phone", e.target.value)} style={input} />
        {edit && <button type="button" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} style={{ minHeight: 42, border: "1px solid #fecaca", color: "#b91c1c", background: "#fff", borderRadius: 8, padding: "0 12px", cursor: "pointer" }}>Remove</button>}
      </div>)}
      {!rows.length && <p style={{ color: "#777", margin: 0 }}>No one added yet — only the office email receives alerts.</p>}
    </div>
    {edit && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
      {rows.length < 5 && <button type="button" onClick={() => setRows((x) => [...x, { name: "", email: "", phone: "" }])} style={{ minHeight: 42, border: `1px solid ${GREEN}`, color: GREEN, background: "#fff", borderRadius: 8, padding: "0 14px", fontWeight: 700, cursor: "pointer" }}>+ Add person</button>}
      <button type="button" disabled={busy} onClick={() => void save()} style={{ minHeight: 42, border: 0, color: "#fff", background: GREEN, borderRadius: 8, padding: "0 18px", fontWeight: 700, cursor: "pointer" }}>{busy ? "Saving…" : "Save recipients"}</button>
    </div>}
    {msg && <p role="status" style={{ marginBottom: 0, fontSize: 14, color: msg.startsWith("✓") ? "#166534" : "#991b1b" }}>{msg}</p>}
  </section>;
}
