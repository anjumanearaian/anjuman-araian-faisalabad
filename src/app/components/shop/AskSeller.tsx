// GOV-09/14: how a buyer reaches the seller. Members see the number; everyone else sends a message that goes straight to the seller.
import { useState } from "react";
import { Link } from "react-router";
import { MessageCircle, Phone } from "lucide-react";
import { priceText, sectionOf, type ShownItem } from "../../../../backend/lib/shopTypes";
import { countContact, messageSeller } from "../../lib/shopStore";
import { whatsappLinkFor } from "../../lib/whatsapp";

export function AskSeller({ x }: { x: ShownItem }) {
  const service = sectionOf(x.section)?.service, [open, setOpen] = useState(false), [f, setF] = useState({ name: "", phone: "", message: `Assalam-o-Alaikum, is "${x.title}" still available?`, extra: "" }), [state, setState] = useState<"" | "busy" | "sent">(""), [error, setError] = useState("");
  if (x.business.phone) {
    const chat = whatsappLinkFor(x.business.whatsapp || x.business.phone, `Assalam-o-Alaikum, I am interested in "${x.title}" (${priceText(x)}).\nhttps://anjumanearaian.org/item/${x.slug}`);
    return <div className="shop-item__actions">{chat && <a className="shop-btn shop-btn--chat" href={chat} target="_blank" rel="noreferrer" onClick={() => countContact(x.slug)}><MessageCircle size={19} aria-hidden />{service ? "Ask on WhatsApp" : "Message on WhatsApp"}</a>}<a className="shop-btn" href={`tel:${x.business.phone}`} onClick={() => countContact(x.slug)}><Phone size={18} aria-hidden />{x.business.phone}</a></div>;
  }
  const send = async () => { setState("busy"); setError(""); try { await messageSeller(x.slug, f); setState("sent"); } catch (e: any) { setState(""); setError(e?.message || "The message could not be sent. Please try again."); } };
  if (state === "sent") return <p role="status" className="shop-ask">Your message was sent to {x.business.name}. The seller will call or message you.</p>;
  return <div className="shop-ask">
    {!open ? <button type="button" className="shop-btn shop-btn--chat" onClick={() => setOpen(true)}><MessageCircle size={19} aria-hidden />Message the seller</button>
      : <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label>Your name<input required minLength={2} maxLength={80} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Your mobile number<input required type="tel" maxLength={20} autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label>Message<textarea required rows={3} maxLength={600} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
        <input className="shop-ask__trap" tabIndex={-1} autoComplete="off" aria-hidden value={f.extra} onChange={(e) => setF({ ...f, extra: e.target.value })} />
        {error && <p role="alert">{error}</p>}
        <button className="shop-btn shop-btn--chat" disabled={state === "busy"}>{state === "busy" ? "Sending..." : "Send to the seller"}</button></form>}
    <p>Anjuman members see the seller's number. <Link to="/member/login">Log in</Link> or <Link to="/member/register">become a member</Link>.</p></div>;
}
