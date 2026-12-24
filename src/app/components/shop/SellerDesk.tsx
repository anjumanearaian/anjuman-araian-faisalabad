// GOV-03/04/09/14: selling in the Araian Bazaar without a company: name and number, the fee when one is due, and the products.
import { useCallback, useEffect, useState } from "react";
import { bazaarText, type BazaarTerms } from "../../../../backend/lib/membershipFees";
import type { SellerDetails, SellerView } from "../../../../backend/lib/shopTypes";
import { fetchSeller, paySeller, saveSeller } from "../../lib/shopStore";
import { uploadFile } from "../../lib/upload";
import { useSiteSettings } from "../../lib/useSiteSettings";
import { offerDay } from "../Offers";
import { PaymentInstructions } from "../PaymentInstructions";
import { ShopManager } from "./ShopManager";
import "../../../styles/member-self-service.css";
import "../../../styles/shop.css";

/** What a listing costs, from the fee record in Admin. */
export function BazaarRates({ terms }: { terms: BazaarTerms }) {
  const t = bazaarText(terms);
  return <div className="bazaar-rates"><div><strong>Anjuman member</strong><span>{t.member}</span></div><div><strong>Not a member</strong><span>{t.other}</span></div></div>;
}

function Payment({ view, onDone }: { view: SellerView; onDone: (v: SellerView) => void }) {
  const { settings, status, refresh } = useSiteSettings(), [f, setF] = useState({ proofUrl: "", method: "", sender: "", reference: "" }), [busy, setBusy] = useState(""), [error, setError] = useState("");
  const upload = async (file?: File) => { if (!file) return; setBusy("Uploading..."); setError(""); try { const proofUrl = await uploadFile(file, "payment-proof"); setF((o) => ({ ...o, proofUrl })); } catch (e: any) { setError(e?.message || "The slip could not be uploaded."); } finally { setBusy(""); } };
  const send = async () => { if (!f.proofUrl) return setError("Upload the payment slip."); setBusy("Sending..."); setError(""); try { onDone(await paySeller(f)); } catch (e: any) { setError(e?.message || "The slip could not be sent."); } finally { setBusy(""); } };
  return <form className="aea-self__card" onSubmit={(e) => { e.preventDefault(); void send(); }}>
    <h4>Pay the listing fee: Rs. {view.fee.toLocaleString("en-US")}</h4><p>Your products show on the website after the office has checked the payment.</p>
    {view.payment?.status === "rejected" && <p role="alert" className="aea-self__notice aea-self__notice--error">The last slip was not accepted.{view.payment.note ? ` Reason: ${view.payment.note}` : ""} Please send a correct one.</p>}
    <PaymentInstructions settings={settings} status={status} onRetry={() => void refresh()} selectedMethod={f.method} onSelectMethod={(method) => setF((o) => ({ ...o, method }))} />
    <div className="aea-self__grid"><label>Name on the paying account<input maxLength={180} value={f.sender} onChange={(e) => setF({ ...f, sender: e.target.value })} /></label><label>Transaction number (optional)<input maxLength={180} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></label>
      <label className="aea-self__wide">Payment slip (photo or PDF)<input type="file" accept="image/*,application/pdf" onChange={(e) => void upload(e.target.files?.[0])} />{f.proofUrl && <span role="status">Slip uploaded.</span>}</label></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__actions"><button className="aea-self__button" disabled={Boolean(busy)}>{busy || "Send the payment slip"}</button></div>
  </form>;
}

export function SellerDesk({ onSignedOut }: { onSignedOut?: () => void }) {
  const [view, setView] = useState<SellerView | null>(null), [form, setForm] = useState<SellerDetails | null>(null), [error, setError] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const show = (v: SellerView) => { setView(v); setForm(v.account ? null : v.details); };
  const load = useCallback(() => fetchSeller().then((v) => { show(v); setError(""); }).catch((e) => { if (e?.status === 401 && onSignedOut) return onSignedOut(); setError(e?.message || "Your bazaar account could not be loaded."); }), [onSignedOut]);
  useEffect(() => { void load(); }, [load]);
  const save = async () => { if (!form) return; setBusy(true); setError(""); try { show(await saveSeller(form)); setNote("Saved. You can add your products now."); } catch (e: any) { setError(e?.message || "This could not be saved."); } finally { setBusy(false); } };
  if (!view) return error ? <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p> : <p role="status">Loading your bazaar account...</p>;
  const a = view.account, s = a?.seller, today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), left = s?.paidUntil ? Math.round((Date.parse(s.paidUntil) - Date.parse(today)) / 864e5) : -1;
  const text = (key: keyof SellerDetails, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label>{label}<input required maxLength={100} value={form![key]} onChange={(e) => setForm({ ...form!, [key]: e.target.value })} {...props} /></label>;
  return <div className="aea-self" style={{ display: "grid", gap: 20 }}>
    {s && a && <section className="aea-self__card"><div className="aea-self__head" style={{ marginBottom: 0 }}><h3 dir="auto">{a.name}</h3>{!form && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { setNote(""); setForm(view.details); }}>Change name or number</button>}</div>
      <p>{s.blocked ? "The office has closed this account. Please contact the office." : s.free ? `Free for you as an Anjuman member. Each product stays ${s.days} days, then you can show it again with one press.` : s.open ? `Your listing is paid until ${offerDay(s.paidUntil!)}. After that day your products leave the website by themselves.` : view.payment?.status === "pending" ? "The office is checking your payment. You can add your products now; they show after the check." : s.paidUntil ? `Your listing ended on ${offerDay(s.paidUntil)}. Your products are saved here and show again after you renew.` : "You can add your products now. They show on the website after the listing fee is paid and checked."}</p></section>}
    {form && <form className="aea-self__card" onSubmit={(e) => { e.preventDefault(); void save(); }}><h4>{a ? "Your name and number" : "Open your bazaar account"}</h4><p>Members of the Anjuman see your number. Other buyers send you a message, and you find it here.</p>
      <div className="aea-self__grid">{text("name", "Your name or shop name")}{text("city", "City")}{text("phone", "Mobile number", { type: "tel", maxLength: 20 })}{text("whatsapp", "WhatsApp number (optional)", { type: "tel", maxLength: 20, required: false })}</div>
      <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Saving..." : a ? "Save" : "Continue"}</button>{a && <button type="button" className="aea-self__button aea-self__button--plain" onClick={() => setForm(null)}>Cancel</button>}</div></form>}
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}{note && <p role="status" className="aea-self__notice">{note}</p>}
    {s && !s.blocked && !s.free && view.fee > 0 && left <= 15 && view.payment?.status !== "pending" && <Payment view={view} onDone={(v) => { show(v); setNote("Your slip was sent. The office will check it."); }} />}
    {a && !s?.blocked && <ShopManager a={a} side="mine" reload={load} />}
  </div>;
}
