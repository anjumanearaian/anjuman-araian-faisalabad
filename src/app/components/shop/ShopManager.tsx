// GOV-03/09/14: where a business adds what it sells. The owner uses it in "My business" and the bazaar account; the office uses the same screen in Admin.
import { useState } from "react";
import { Plus } from "lucide-react";
import { daysLeft, MAX_ITEM_PHOTOS, priceText, sectionName, sectionOf, SHOP_SECTIONS, type ItemInput, type OwnItem, type ShopAccount } from "../../../../backend/lib/shopTypes";
import { quickItem, removeItem, saveItem, type ShopSide } from "../../lib/shopStore";
import { MultiImageUpload } from "../ui/MultiImageUpload";
import { whatsappLinkFor } from "../../lib/whatsapp";
import { offerDay } from "../Offers";
import { CouponDesk } from "../coupons/CouponDesk";
import { ReachReport } from "./ReachReport";
import "../../../styles/member-self-service.css";
import "../../../styles/shop.css";

const STATUS: Record<string, { text: string; bg: string; color: string }> = {
  pending: { text: "Waiting for office review", bg: "#fef9c3", color: "#713f12" }, approved: { text: "On the website", bg: "#dcfce7", color: "#166534" },
  rejected: { text: "Not approved", bg: "#fee2e2", color: "#991b1b" }, sold: { text: "Sold or not available", bg: "#e8ebe9", color: "#33413a" },
};
// A finished free listing keeps its photos and text, so the member shows it again with one press.
const ENDED = { text: "Time is over, not on the website", bg: "#fdeccd", color: "#6b3d00" };
const todayPk = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
type Draft = ItemInput & { id?: string; priceBox: string };
const blank: Draft = { title: "", section: "", price: null, priceBox: "", priceNote: "", condition: "", description: "", details: [], photos: [] };

function ItemForm({ start, side, businessId, onDone, onCancel }: { start: Draft; side: ShopSide; businessId: string; onDone: (text: string) => void; onCancel: () => void }) {
  const [d, setD] = useState(start), [error, setError] = useState(""), [busy, setBusy] = useState(false), [extra, setExtra] = useState("");
  const set = (part: Partial<Draft>) => { setD((o) => ({ ...o, ...part })); setError(""); }, service = Boolean(sectionOf(d.section)?.service);
  // Suggested details of this kind first, then the ones already written.
  const labels = [...new Set([...(sectionOf(d.section)?.fields || []), ...d.details.map((x) => x.label)])];
  const detail = (label: string, value: string) => set({ details: d.details.some((x) => x.label === label) ? d.details.map((x) => (x.label === label ? { label, value } : x)) : [...d.details, { label, value }] });
  const save = async () => {
    const digits = d.priceBox.replace(/[,\s]/g, "");
    if (!d.section) return setError("Choose what kind of thing it is.");
    if (d.title.trim().length < 3) return setError("Write the name of the item.");
    if (digits && !(Number.isSafeInteger(Number(digits)) && Number(digits) > 0)) return setError("Write the price as a whole number, or leave it empty.");
    if (!d.photos.length && !service) return setError("Add at least one photo.");
    setBusy(true); setError("");
    try {
      await saveItem(side, businessId, { title: d.title.trim(), section: d.section, price: digits ? Number(digits) : null, priceNote: d.priceNote.trim(), condition: service ? "" : d.condition, description: d.description.trim(), details: d.details.map((x) => ({ label: x.label, value: x.value.trim() })).filter((x) => x.value).slice(0, 12), photos: d.photos }, d.id);
      onDone(side === "admin" ? "Saved. It is on the website now." : "Saved. The office will look at it, then it shows on the website.");
    } catch (e: any) { setError(e?.message || "The item could not be saved."); } finally { setBusy(false); }
  };
  return <form className="aea-self__card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <h4>{d.id ? "Change item" : "Add an item or service"}</h4>
    <div className="aea-self__grid">
      <label>What is it?<select value={d.section} onChange={(e) => set({ section: e.target.value })}><option value="">Select</option>{SHOP_SECTIONS.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></label>
      <label>Name<input maxLength={100} value={d.title} placeholder={d.section === "vehicles" ? "Toyota Corolla GLi 2018" : service ? "Property and family cases" : "Lawn suit, 3 pieces"} onChange={(e) => set({ title: e.target.value })} /></label>
      <label>{service ? "Fee in rupees (optional)" : "Price in rupees (optional)"}<input inputMode="numeric" maxLength={16} value={d.priceBox} onChange={(e) => set({ priceBox: e.target.value.replace(/[^\d,\s]/g, "") })} /></label>
      <label>Note with the price (optional)<input maxLength={60} value={d.priceNote} placeholder="per suit, or price can be discussed" onChange={(e) => set({ priceNote: e.target.value })} /></label>
      {!service && d.section && <label>Condition<select value={d.condition} onChange={(e) => set({ condition: e.target.value as Draft["condition"] })}><option value="">Not needed</option><option value="new">New</option><option value="used">Used</option></select></label>}
      {d.section && <fieldset className="aea-self__wide shop-details"><legend>Details (fill what fits)</legend><div className="aea-self__grid" style={{ marginTop: 6 }}>{labels.map((label) => <label key={label}>{label}<input maxLength={120} value={d.details.find((x) => x.label === label)?.value || ""} onChange={(e) => detail(label, e.target.value)} /></label>)}</div>
        {labels.length < 12 && <div className="shop-add"><label>Another detail<input maxLength={40} value={extra} placeholder="For example: Delivery" onChange={(e) => setExtra(e.target.value)} /></label><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { const label = extra.trim(); if (label && !labels.includes(label)) { detail(label, ""); setExtra(""); } }}>Add</button></div>}</fieldset>}
      <label className="aea-self__wide">Description<textarea rows={5} maxLength={3000} value={d.description} onChange={(e) => set({ description: e.target.value })} /></label>
      <div className="aea-self__wide"><MultiImageUpload label="Photos" guidance={`Up to ${MAX_ITEM_PHOTOS} clear photos. The first one is the main photo.`} images={d.photos} onChange={(photos) => set({ photos })} maxFiles={MAX_ITEM_PHOTOS} imageMaxWidth={1200} imageMaxHeight={1200} imageQuality={0.78} /></div>
    </div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>{busy ? "Saving..." : side === "admin" ? "Save and show" : "Send for review"}</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}

export function ShopManager({ a, side, reload, listed }: { a: ShopAccount; side: ShopSide; reload: () => Promise<unknown>; /** The name and state already stand above. */ listed?: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null), [note, setNote] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [price, setPrice] = useState<{ id: string; value: string } | null>(null);
  const act = async (job: () => Promise<unknown>, done: string) => { setBusy(true); setError(""); setNote(""); try { await job(); await reload(); setNote(done); } catch (e: any) { setError(e?.message || "This did not work. Please try again."); } finally { setBusy(false); } };
  const edit = (i: OwnItem) => { setNote(""); setError(""); setDraft({ id: i.id, title: i.title, section: i.section, price: i.price, priceBox: i.price ? i.price.toLocaleString("en-US") : "", priceNote: i.priceNote, condition: i.condition, description: i.description, details: i.details, photos: i.photos }); };
  const savePrice = (i: OwnItem) => { const n = Number((price?.value || "").replace(/[,\s]/g, "")) || null; void act(() => quickItem(side, i.id, { price: n }), "New price saved. It shows on the website now.").then(() => setPrice(null)); };
  const left = daysLeft(a.endsOn, todayPk()), full = a.itemsUsed >= a.itemsAllowed;
  return <div className="aea-self shop-manager">
    {side === "mine" && !a.seller && <section className="aea-self__card">{listed ? <h4>Package · پیکیج</h4> : <h3 dir="auto">{a.name}</h3>}
      <p>{a.packageName} package{a.endsOn ? `, until ${offerDay(a.endsOn)}` : ""}.{left !== null && left <= 30 ? left < 0 ? " The package year has ended. Contact the office to renew it." : ` ${left} days left. Contact the office to renew it.` : ""}</p>
      {!listed && a.status !== "approved" && <p>{a.status === "archived" ? "The office has taken this business off the website. Your products and results are kept. Please contact the office to bring it back." : "This business is not on the website yet. What you add shows after the office approves the business."}</p>}
      {a.counts.length > 0 && <ul className="shop-counts">{a.counts.map((c) => <li key={c.key}><strong>{c.done} of {c.allowed}</strong> {c.name}</li>)}</ul>}
      {a.promotions.length > 0 && <details><summary>Work done for this business ({a.promotions.length})</summary><ul>{a.promotions.map((p) => <li key={p.id}>{offerDay(p.doneOn)}: {a.counts.find((c) => c.key === p.kind)?.name || p.kind}{p.title ? `, ${p.title}` : ""}{p.link && <> (<a href={p.link} target="_blank" rel="noreferrer">open</a>)</>}</li>)}</ul></details>}
    </section>}
    {side === "mine" && !a.seller && <CouponDesk businessId={a.id} side="desk" />}
    {side === "mine" && !a.seller && <ReachReport a={a} />}
    {a.messages.length > 0 && <section className="aea-self__card"><h4>Messages from buyers</h4><ul className="shop-messages">{a.messages.map((m) => { const chat = whatsappLinkFor(m.phone, `Assalam-o-Alaikum ${m.name}, about "${m.title}" in the Araian Bazaar.`); return <li key={m.id}><p><strong dir="auto">{m.name}</strong> about <span dir="auto">{m.title}</span>, {offerDay(String(m.createdAt).slice(0, 10))}</p><p dir="auto" style={{ whiteSpace: "pre-line" }}>{m.message}</p><p className="shop-own__actions"><a href={`tel:${m.phone.replace(/[^+\d]/g, "")}`}>Call {m.phone}</a>{chat && <a href={chat} target="_blank" rel="noreferrer">Reply on WhatsApp</a>}</p></li>; })}</ul></section>}
    {(a.itemsAllowed > 0 || side === "admin") && <><div className="aea-self__head"><div><h4>Products in the Araian Bazaar</h4>{a.itemsAllowed > 0 && <p className="aea-self__muted" style={{ margin: "4px 0 0" }}>{a.itemsUsed} of {a.itemsAllowed} places used</p>}</div>
      {!draft && a.itemsAllowed > 0 && <button type="button" className="aea-self__button" disabled={full} onClick={() => { setNote(""); setError(""); setDraft(blank); }}><Plus size={18} aria-hidden style={{ marginRight: 6 }} />Add item</button>}</div></>}
    {a.itemsAllowed === 0 && side === "admin" && <p>The {a.packageName} package has no products in the bazaar. Change the package of this business, or set a number for the package in Settings, Fees.</p>}
    {full && a.itemsAllowed > 0 && !draft && <p>All places are used. Mark an item as sold or remove one to add another.</p>}
    {note && <p role="status" className="aea-self__notice">{note}</p>}{error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {draft && <ItemForm key={draft.id || "new"} start={draft} side={side} businessId={a.id} onCancel={() => setDraft(null)} onDone={(text) => { setDraft(null); void reload().then(() => setNote(text)); }} />}
    {!draft && <ul className="shop-own">{a.items.map((i) => { const live = i.status === "approved" && !i.sold, over = live && Boolean(a.seller && (a.seller.free ? (i.endsOn || "") < todayPk() : !a.seller.open)), s = over ? (a.seller!.free || a.seller!.paidUntil ? ENDED : { ...STATUS.pending, text: "Approved, waiting for the listing fee" }) : STATUS[i.sold ? "sold" : i.status]; return <li key={i.id} className="aea-self__card">
      {i.photos[0] ? <img src={i.photos[0]} alt="" loading="lazy" /> : <span className="shop-own__none" aria-hidden />}
      <div><span className="aea-self__status" style={{ background: s.bg, color: s.color }}>{s.text}</span><h4 dir="auto">{i.title}</h4><p>{priceText(i)}{i.price && i.priceNote ? ` ${i.priceNote}` : ""}, {sectionName(i.section)}</p>
        {i.status === "rejected" && i.reviewNote && <p><strong>Reason:</strong> {i.reviewNote}</p>}
        <p className="aea-self__muted">Opened {i.opens} times, contacted {i.contacts} times{live && !over && a.seller?.free && i.endsOn ? `. On the website until ${offerDay(i.endsOn)}` : ""}</p>
        {price?.id === i.id ? <form className="shop-add" onSubmit={(e) => { e.preventDefault(); savePrice(i); }}><label>New price in rupees<input inputMode="numeric" autoFocus value={price.value} onChange={(e) => setPrice({ id: i.id, value: e.target.value.replace(/[^\d,\s]/g, "") })} /></label><button className="aea-self__button" disabled={busy}>Save</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => setPrice(null)}>Cancel</button></form>
          : <div className="shop-own__actions">{over && a.seller?.free && <button type="button" disabled={busy} onClick={() => void act(() => quickItem(side, i.id, { again: true }), "It is on the website again.")}>Show again for {a.seller.days} days</button>}{live && !over && a.status === "approved" && <a href={`/item/${i.slug}`} target="_blank" rel="noreferrer">Open page</a>}<button type="button" disabled={busy} onClick={() => edit(i)}>Edit</button><button type="button" disabled={busy} onClick={() => setPrice({ id: i.id, value: i.price ? String(i.price) : "" })}>Change price</button><button type="button" disabled={busy} onClick={() => void act(() => quickItem(side, i.id, { sold: !i.sold }), i.sold ? "It is for sale again." : "Marked as sold.")}>{i.sold ? "For sale again" : "Mark as sold"}</button><button type="button" disabled={busy} onClick={() => { if (window.confirm(`Remove "${i.title}"?`)) void act(() => removeItem(side, i.id), "Removed."); }}>Remove</button></div>}
      </div></li>; })}</ul>}
    {!draft && !a.items.length && a.itemsAllowed > 0 && <p>Nothing added yet. Add a car, a dress, a machine or a service with its photos and price.</p>}
  </div>;
}
