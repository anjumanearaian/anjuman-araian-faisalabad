// GOV-03/09/14: the sender's view of their conversation, opened from the link in the reply email.
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router";

const GREEN = "#1a4d2e", GOLD = "#c8a45d";
type Conv = { name: string; message: string; createdAt: string; replies: Array<{ id: string; from: string; mine: boolean; body: string; createdAt: string }> };

export function MessageConversationPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const t = params.get("t") || "";
  const url = `/api/__proxy__messages__public__conversation__${encodeURIComponent(id)}?t=${encodeURIComponent(t)}`;
  const [conv, setConv] = useState<Conv | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => fetch(url).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "This conversation link is not valid."); setConv(d); }).catch((e) => setError(e.message));
  useEffect(() => { void load(); }, [url]);
  const send = async () => {
    setBusy(true); setStatus("");
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text.trim() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not send your reply.");
      setText(""); setStatus("✓ Your reply has been sent to Anjuman-e-Araian Faisalabad."); await load();
    } catch (e: any) { setStatus(e.message); } finally { setBusy(false); }
  };
  const date = (v: string) => new Date(v).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return <div style={{ background: "#faf8f3", minHeight: "70vh", padding: "40px 16px" }}>
    <div style={{ maxWidth: 720, margin: "0 auto", background: "white", borderRadius: 16, boxShadow: "0 8px 30px rgba(0,0,0,.06)", borderTop: `5px solid ${GOLD}`, padding: "26px 20px" }}>
      <h1 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, margin: "0 0 4px" }}>Your conversation</h1>
      <p style={{ color: "#666", margin: "0 0 20px", fontSize: 15 }}>With Anjuman-e-Araian Faisalabad</p>
      {error && <p role="alert" style={{ color: "#991b1b", fontSize: 16 }}>{error}</p>}
      {conv && <>
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ justifySelf: "end", maxWidth: "88%", background: "#f3f4f6", borderRadius: "14px 14px 4px 14px", padding: "12px 14px" }}>
            <div dir="auto" style={{ whiteSpace: "pre-wrap", fontSize: 16, lineHeight: 1.6 }}>{conv.message}</div>
            <div style={{ fontSize: 12, color: "#777", marginTop: 6 }}>You · {date(conv.createdAt)}</div>
          </div>
          {conv.replies.map((r) => <div key={r.id} style={{ justifySelf: r.mine ? "end" : "start", maxWidth: "88%", background: r.mine ? "#f3f4f6" : GREEN, color: r.mine ? "#222" : "white", borderRadius: r.mine ? "14px 14px 4px 14px" : "14px 14px 14px 4px", padding: "12px 14px" }}>
            <div dir="auto" style={{ whiteSpace: "pre-wrap", fontSize: 16, lineHeight: 1.6 }}>{r.body}</div>
            <div style={{ fontSize: 12, opacity: .75, marginTop: 6 }}>{r.mine ? "You" : r.from} · {date(r.createdAt)}</div>
          </div>)}
        </div>
        <label style={{ display: "block", marginTop: 20, fontWeight: 700, color: GREEN }}>Your reply
          <textarea dir="auto" value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} style={{ display: "block", width: "100%", minHeight: 110, marginTop: 6, boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 10, padding: 12, fontSize: 16, fontFamily: "inherit" }} />
        </label>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
          <span role="status" style={{ fontSize: 14, color: status.startsWith("✓") ? "#166534" : "#991b1b" }}>{status}</span>
          <button type="button" disabled={busy || text.trim().length < 2} onClick={() => void send()} style={{ background: GREEN, color: "white", border: "none", borderRadius: 10, padding: "12px 22px", minHeight: 48, fontSize: 16, fontWeight: 700, cursor: "pointer", opacity: busy || text.trim().length < 2 ? .6 : 1 }}>{busy ? "Sending…" : "Send reply"}</button>
        </div>
      </>}
    </div>
  </div>;
}
