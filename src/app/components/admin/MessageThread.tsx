// GOV-03/09/14: conversation under a contact message — admin replies (emailed to the sender) and the
// sender's answers (sent through the signed link in that email), plus earlier messages from the same email.
import { useEffect, useRef, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { readWhatsappUrl } from "../../lib/whatsapp";
import { WhatsAppSendDialog } from "./WhatsAppSendDialog";

const GREEN = "#1a4d2e";
type Reply = { id: string; direction: "admin" | "sender"; body: string; authorName: string | null; channel?: "email" | "whatsapp" | "website"; emailSent: boolean; createdAt: string };
type Thread = { replies: Reply[]; otherMessages: Array<{ id: string; message: string; status: string; createdAt: string }> };

export function MessageThread({ messageId, senderName, senderPhone }: { messageId: string; senderName: string; senderPhone?: string | null }) {
  const hasPhone = String(senderPhone || "").replace(/\D/g, "").length >= 10;
  const [thread, setThread] = useState<Thread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [wa, setWa] = useState<{ phone: string; text: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const load = () => apiClient<Thread>(`/messages/${messageId}/thread`).then(setThread).catch((e) => setMsg(e?.message || "Could not load the conversation."));
  useEffect(() => { void load(); }, [messageId]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [thread?.replies.length]);
  const send = async (channel: "email" | "whatsapp") => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true); setMsg("");
    try {
      const r = await apiClient<{ emailSent: boolean; whatsappUrl: string | null }>(`/messages/${messageId}/reply`, { method: "POST", body: JSON.stringify({ body: text.trim(), channel }) });
      setText("");
      if (channel === "whatsapp" && r.whatsappUrl) {
        setWa(readWhatsappUrl(r.whatsappUrl));
        setMsg("✓ Saved in this conversation. Now open WhatsApp and press Send there.");
      } else setMsg(r.emailSent ? "✓ Reply sent by email and saved in this conversation." : "Saved in the conversation, but the email could not be sent. Check the email settings and try again.");
      await load();
    } catch (e: any) { setMsg(e?.message || "Could not send the reply."); } finally { setBusy(false); }
  };
  const logTheirs = async () => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true); setMsg("");
    try {
      await apiClient(`/messages/${messageId}/log-sender-reply`, { method: "POST", body: JSON.stringify({ body: text.trim() }) });
      setText(""); setMsg(`✓ ${senderName}'s reply is saved in this conversation.`); await load();
    } catch (e: any) { setMsg(e?.message || "Could not save it."); } finally { setBusy(false); }
  };
  const via = (r: Reply) => r.channel === "whatsapp" ? " · WhatsApp" : r.channel === "website" ? " · via website" : r.direction === "admin" ? (r.emailSent ? " · emailed" : " · email not sent") : "";
  return <section aria-label="Conversation" style={{ marginTop: 22 }}>
    {wa && <WhatsAppSendDialog name={senderName} phone={"+" + wa.phone} templates={[{ label: "Reply", text: wa.text }]} onClose={() => setWa(null)} />}
    <div style={{ fontSize: 11, color: "#888", textTransform: "uppercase", fontWeight: 700, marginBottom: 8 }}>Conversation</div>
    <div style={{ display: "grid", gap: 10, maxHeight: 320, overflowY: "auto", padding: "2px 2px 6px" }}>
      {thread?.replies.length === 0 && <p style={{ color: "#888", fontSize: 14, margin: 0 }}>No replies yet. Your reply will be emailed to {senderName} and saved here.</p>}
      {thread?.replies.map((r) => <div key={r.id} style={{ justifySelf: r.direction === "admin" ? "end" : "start", maxWidth: "85%", background: r.direction === "admin" ? "#1a4d2e" : "#f3f4f6", color: r.direction === "admin" ? "white" : "#222", borderRadius: r.direction === "admin" ? "14px 14px 4px 14px" : "14px 14px 14px 4px", padding: "10px 14px" }}>
        <div dir="auto" style={{ whiteSpace: "pre-wrap", fontSize: 15, lineHeight: 1.55 }}>{r.body}</div>
        <div style={{ fontSize: 11, opacity: .75, marginTop: 6 }}>{r.direction === "admin" ? (r.authorName || "Admin") : senderName} · {new Date(r.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{via(r)}</div>
      </div>)}
      <div ref={end} />
    </div>
    <label style={{ display: "block", marginTop: 12 }}>
      <span style={{ position: "absolute", left: -9999 }}>Reply</span>
      <textarea dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Write a reply to ${senderName}…`} maxLength={5000}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send("email"); }}
        style={{ width: "100%", minHeight: 90, boxSizing: "border-box", border: "1px solid #d1d5db", borderRadius: 10, padding: 12, fontSize: 15, lineHeight: 1.5, fontFamily: "inherit" }} />
    </label>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
      <span role="status" style={{ fontSize: 13, color: msg.startsWith("✓") ? "#166534" : msg ? "#991b1b" : "#888" }}>{msg || "Ctrl + Enter to send"}</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={() => void send("email")} disabled={busy || text.trim().length < 2} style={{ background: "#1d4ed8", color: "white", border: "none", borderRadius: 8, padding: "10px 16px", minHeight: 44, fontWeight: 700, fontSize: 15, cursor: "pointer", opacity: busy || text.trim().length < 2 ? .6 : 1 }}>{busy ? "Sending…" : "✉ Send by email"}</button>
        <button type="button" onClick={() => void send("whatsapp")} disabled={busy || text.trim().length < 2 || !hasPhone} style={{ background: "#16a34a", color: "white", border: "none", borderRadius: 8, padding: "10px 16px", minHeight: 44, fontWeight: 700, fontSize: 15, cursor: "pointer", opacity: busy || text.trim().length < 2 || !hasPhone ? .6 : 1 }}>WhatsApp</button>
      </div>
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 6, fontSize: 13, color: "#6b7280" }}>
      <span>{hasPhone ? "WhatsApp saves the reply here, then you choose the WhatsApp app or WhatsApp Web." : "No mobile number on this message, so WhatsApp is off."}</span>
      <button type="button" onClick={() => void logTheirs()} disabled={busy || text.trim().length < 2} style={{ background: "none", border: "none", color: "#1a4d2e", fontWeight: 700, textDecoration: "underline", cursor: "pointer", padding: 0, minHeight: 32 }}>Save as {senderName}'s reply (got on WhatsApp)</button>
    </div>
    {!!thread?.otherMessages.length && <details style={{ marginTop: 16 }}>
      <summary style={{ cursor: "pointer", fontWeight: 700, color: GREEN, fontSize: 14 }}>Other messages from this sender ({thread.otherMessages.length})</summary>
      <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 8 }}>{thread.otherMessages.map((m) => <li key={m.id} style={{ background: "#f9fafb", borderRadius: 8, padding: 10, fontSize: 14 }}>
        <div style={{ color: "#888", fontSize: 12 }}>{new Date(m.createdAt).toLocaleString("en-GB")} · {m.status}</div><div dir="auto" style={{ whiteSpace: "pre-wrap" }}>{m.message}</div></li>)}</ul>
    </details>}
  </section>;
}
