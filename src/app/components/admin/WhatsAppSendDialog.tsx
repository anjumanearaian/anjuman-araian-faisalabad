// GOV-03/09: office WhatsApp message. Every action is a real link the officer clicks, so no pop-up
// blocker is involved, and on a computer the chat opens straight in the WhatsApp program or WhatsApp Web.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { isPhoneDevice, whatsappAppUrl, whatsappNumber, whatsappUniversalUrl, whatsappWebUrl } from "../../lib/whatsapp";

const GREEN = "#1a4d2e";
const button: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "10px 16px", borderRadius: 10, border: 0, fontWeight: 700, fontSize: 15, textDecoration: "none", cursor: "pointer", boxSizing: "border-box" };
const input: CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 6, padding: "10px 12px", border: "1px solid #cbd8cf", borderRadius: 10, fontSize: 15, fontFamily: "inherit" };

export type WhatsAppTemplate = { label: string; text: string };

export function WhatsAppSendDialog({ name, phone, email, templates, children, onClose }: { name: string; phone?: string | null; email?: string | null; templates: WhatsAppTemplate[]; children?: ReactNode; onClose: () => void }) {
  const [number, setNumber] = useState(String(phone || ""));
  const [text, setText] = useState(templates[0]?.text || "");
  const [note, setNote] = useState("");
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const to = whatsappNumber(number);
  const mobile = isPhoneDevice();
  const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim()) && !/\.local$/i.test(String(email).trim()) ? String(email).trim() : "";
  const opened = () => setNote("WhatsApp is opening with the message ready. Press Send there.");
  const copyNumber = async () => { try { await navigator.clipboard.writeText("+" + to); setNote("Number copied. In WhatsApp press New chat and paste it there."); } catch { setNote("Could not copy. Select the number and copy it yourself."); } };
  const copy = async () => { try { await navigator.clipboard.writeText(text); setNote("Message copied. Paste it in WhatsApp."); } catch { setNote("Could not copy. Select the message and copy it yourself."); } };
  return <div role="dialog" aria-modal="true" aria-label={"WhatsApp message to " + name} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,.5)", display: "grid", placeItems: "center", padding: 16 }}>
    <div style={{ background: "white", borderRadius: 14, width: "min(620px,100%)", maxHeight: "92vh", overflow: "auto", padding: 20, boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h2 style={{ color: GREEN, margin: 0, fontSize: 20 }}>WhatsApp message to {name}</h2>
        <button type="button" aria-label="Close" onClick={onClose} style={{ ...button, padding: 8, minWidth: 44, background: "#f1f5f2", color: GREEN }}>✕</button>
      </div>
      <label style={{ display: "block", marginTop: 14, color: GREEN, fontWeight: 700, fontSize: 14 }}>WhatsApp number
        <input autoFocus inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="03001234567" aria-invalid={!to} style={input} /></label>
      <p style={{ margin: "6px 0 0", fontSize: 13, color: to ? "#166534" : "#b91c1c" }}>{to ? "Will open +" + to : number.trim() ? "This is not a complete mobile number. Use 03001234567, or start with + and the country code." : "No number is saved. Type one here, then also save it in the member's record."}</p>
      {templates.length > 1 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>{templates.map((t) => <button key={t.label} type="button" onClick={() => setText(t.text)} aria-pressed={text === t.text} style={{ ...button, fontSize: 14, background: text === t.text ? GREEN : "white", color: text === t.text ? "white" : GREEN, border: "1px solid " + GREEN }}>{t.label}</button>)}</div>}
      <label style={{ display: "block", marginTop: 14, color: GREEN, fontWeight: 700, fontSize: 14 }}>Message
        <textarea dir="auto" value={text} onChange={(e) => setText(e.target.value)} style={{ ...input, minHeight: 190, lineHeight: 1.5 }} /></label>
      {children}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        {to && text.trim() ? mobile
          ? <a href={whatsappUniversalUrl(to, text)} target="_blank" rel="noopener noreferrer" onClick={opened} style={{ ...button, background: "#15803d", color: "white" }}>Open WhatsApp</a>
          : <><a href={whatsappAppUrl(to, text)} onClick={opened} style={{ ...button, background: "#15803d", color: "white" }}>Open WhatsApp app</a>
            <a href={whatsappWebUrl(to, text)} target="_blank" rel="noopener noreferrer" onClick={opened} style={{ ...button, background: "white", color: "#15803d", border: "1px solid #15803d" }}>Open WhatsApp Web</a></> : null}
        {mail && text.trim() && <a href={"mailto:" + encodeURIComponent(mail) + "?subject=" + encodeURIComponent("Anjuman-e-Araian Faisalabad") + "&body=" + encodeURIComponent(text)} onClick={() => setNote("Your email program is opening with the message ready. Press Send there.")} style={{ ...button, background: "#1d4ed8", color: "white" }}>Send by email</a>}
        {to && <button type="button" onClick={() => void copyNumber()} style={{ ...button, background: "#f1f5f2", color: GREEN }}>Copy number</button>}
        <button type="button" onClick={() => void copy()} disabled={!text.trim()} style={{ ...button, background: "#f1f5f2", color: GREEN }}>Copy message</button>
      </div>
      <p role="status" style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.6, margin: "10px 0 0" }}>{note || "The message is sent only after you press Send in WhatsApp."}</p>
      {!mobile && <div style={{ fontSize: 14, color: "#4b5563", lineHeight: 1.6, marginTop: 8 }}>
        <div>If WhatsApp opens but shows another chat: press Copy number, start a New chat and paste it, then come back for Copy message.</div>
        <div dir="rtl" lang="ur" style={{ lineHeight: 2 }}>اگر واٹس ایپ کھلے مگر کوئی اور چیٹ نظر آئے: نمبر کاپی کریں، واٹس ایپ میں نئی چیٹ کھول کر وہاں پیسٹ کریں، پھر پیغام کاپی کر کے بھیج دیں۔</div>
      </div>}
    </div>
  </div>;
}
