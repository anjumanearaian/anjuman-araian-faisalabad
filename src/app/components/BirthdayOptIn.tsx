// GOV-03/09/14: the member decides whether the website wishes them on their birthday.
// Only name, post and (public cards only) photo are shown; never the date, year or age.
import { useEffect, useState } from "react";

const GREEN = "#1a4d2e";
const authHeaders = (): Record<string, string> => {
  let token: string | null = null;
  try { token = localStorage.getItem("araian_member_token"); } catch { token = null; }
  return token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
};

export function BirthdayOptIn({ memberId, onDobSaved }: { memberId: string; onDobSaved?: () => void }) {
  const [state, setState] = useState<{ announce: boolean; hasDob: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const [dob, setDob] = useState("");
  const url = `/api/__proxy__members__${encodeURIComponent(memberId)}__birthday-announcement`;
  useEffect(() => { fetch(url, { headers: authHeaders() }).then(r => r.ok ? r.json() : null).then(setState).catch(() => setState(null)); }, [url]);
  if (!state) return null;
  const save = async (announce: boolean, birthDate?: string) => {
    setMsg("");
    try {
      const r = await fetch(url, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ announce, ...(birthDate ? { dob: birthDate } : {}) }) });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error(data?.error);
      setState({ announce, hasDob: data?.hasDob ?? state.hasDob });
      if (birthDate) onDobSaved?.();
      setMsg(birthDate ? "✓ Your date of birth is saved." : announce ? "✓ Your birthday will be announced on the website." : "✓ Your birthday will not be announced.");
    } catch (e: any) { setMsg(e?.message || "Could not save. Please try again."); }
  };
  return <section aria-label="Birthday announcement" style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, margin: "18px 0" }}>
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", fontSize: 16, cursor: state.hasDob ? "pointer" : "not-allowed" }}>
      <input type="checkbox" checked={state.announce} disabled={!state.hasDob} onChange={e => void save(e.target.checked)} style={{ width: 22, height: 22, marginTop: 2 }} />
      <span><strong style={{ color: GREEN }}>Announce my birthday on the website</strong><br />
        <span style={{ fontSize: 14, color: "#555" }}>On your birthday, visitors see a greeting with your name and post. Your date of birth, year and age are never shown.{!state.hasDob && " Add your date of birth below first."}</span></span>
    </label>
    {!state.hasDob && <form onSubmit={e => { e.preventDefault(); if (dob) void save(state.announce, dob); }} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "end", marginTop: 14 }}>
      <label style={{ fontWeight: 700, color: GREEN }}>Date of birth, as on your CNIC<input type="date" required value={dob} min="1900-01-01" max={new Date().toISOString().slice(0, 10)} onChange={e => setDob(e.target.value)} style={{ display: "block", marginTop: 6, minHeight: 46, padding: "8px 12px", border: "1px solid #bfd0c4", borderRadius: 8, fontSize: 16 }} /></label>
      <button type="submit" disabled={!dob} style={{ minHeight: 46, padding: "8px 18px", border: 0, borderRadius: 8, background: GREEN, color: "white", fontSize: 16, fontWeight: 700, cursor: dob ? "pointer" : "not-allowed", opacity: dob ? 1 : .6 }}>Save date of birth</button>
      <span style={{ flexBasis: "100%", fontSize: 14, color: "#555" }}>You can add it once. After that, the office makes any correction.</span>
    </form>}
    {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 14, color: msg.startsWith("✓") ? "#166534" : "#991b1b" }}>{msg}</p>}
  </section>;
}
