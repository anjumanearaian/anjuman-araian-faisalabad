// GOV-03/09/14: the member decides whether the website wishes them on their birthday.
// Only name, post and (public cards only) photo are shown; never the date, year or age.
import { useEffect, useState } from "react";

const GREEN = "#1a4d2e";
const authHeaders = (): Record<string, string> => {
  let token: string | null = null;
  try { token = localStorage.getItem("araian_member_token"); } catch { token = null; }
  return token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
};

export function BirthdayOptIn({ memberId }: { memberId: string }) {
  const [state, setState] = useState<{ announce: boolean; hasDob: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const url = `/api/__proxy__members__${encodeURIComponent(memberId)}__birthday-announcement`;
  useEffect(() => { fetch(url, { headers: authHeaders() }).then(r => r.ok ? r.json() : null).then(setState).catch(() => setState(null)); }, [url]);
  if (!state) return null;
  const save = async (announce: boolean) => {
    setMsg("");
    try {
      const r = await fetch(url, { method: "PUT", headers: authHeaders(), body: JSON.stringify({ announce }) });
      if (!r.ok) throw new Error();
      setState({ ...state, announce });
      setMsg(announce ? "✓ Your birthday will be announced on the website." : "✓ Your birthday will not be announced.");
    } catch { setMsg("Could not save. Please try again."); }
  };
  return <section aria-label="Birthday announcement" style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 16, margin: "18px 0" }}>
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", fontSize: 16, cursor: state.hasDob ? "pointer" : "not-allowed" }}>
      <input type="checkbox" checked={state.announce} disabled={!state.hasDob} onChange={e => void save(e.target.checked)} style={{ width: 22, height: 22, marginTop: 2 }} />
      <span><strong style={{ color: GREEN }}>Announce my birthday on the website</strong><br />
        <span style={{ fontSize: 14, color: "#555" }}>On your birthday, visitors see a greeting with your name and post. Your date of birth, year and age are never shown.{!state.hasDob && " Add your date of birth in Edit Profile first."}</span></span>
    </label>
    {msg && <p role="status" style={{ margin: "8px 0 0", fontSize: 14, color: msg.startsWith("✓") ? "#166534" : "#991b1b" }}>{msg}</p>}
  </section>;
}
