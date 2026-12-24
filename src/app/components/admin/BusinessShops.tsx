// GOV-03/05/07/09: the office side of the online shops: review, owner account, package year and social media work.
import { useCallback, useEffect, useState } from "react";
import { priceText, sectionName, type OwnItem, type ShopAccount } from "../../../../backend/lib/shopTypes";
import type { PromoRate } from "../../../../backend/lib/membershipFees";
import { addPromotion, closeSeller, fetchShopAccount, fetchShopOffice, removePromotion, reviewItem, saveShopAccount, type AccountRow, type SellerRow } from "../../lib/shopStore";
import { offerDay } from "../Offers";
import { ReachReport } from "../shop/ReachReport";
import { ShopManager } from "../shop/ShopManager";
import "../../../styles/member-self-service.css";
import "../../../styles/shop.css";

const today = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const ends = (a: Pick<AccountRow, "endsOn" | "daysLeft">) => (a.daysLeft === null ? "Dates not set" : a.daysLeft < 0 ? `Ended ${offerDay(a.endsOn!)}` : a.daysLeft <= 30 ? `${a.daysLeft} days left` : `Until ${offerDay(a.endsOn!)}`);

type Office = { ready: boolean; waiting: Array<OwnItem & { businessName: string }>; accounts: AccountRow[]; sellers: SellerRow[] };
function useOffice(version: number) {
  const [view, setView] = useState<Office | null>(null), [error, setError] = useState("");
  const load = useCallback(() => fetchShopOffice().then((v) => { setView(v); setError(""); }).catch((e) => setError(e?.message || "The shops could not be loaded.")), []);
  useEffect(() => { void load(); }, [load, version]);
  return { view, error, setError, load };
}
/** Above the business table: package years and promotion work. Products are on the bazaar page. */
export function ShopOfficePanel({ version, onOpen }: { version: number; onOpen: (businessId: string) => void }) {
  const { view, error } = useOffice(version);
  if (view && !view.ready) return null;
  const renew = view?.accounts.filter((a) => a.daysLeft !== null && a.daysLeft <= 30).length || 0, due = (a: AccountRow) => a.counts.filter((c) => c.done < c.allowed);
  return <section id="shops" className="aea-self aea-self__card" style={{ margin: "0 0 20px" }}>
    <div className="aea-self__head" style={{ marginBottom: 0 }}><h3>Company promotion</h3><span>{!view ? "Loading..." : renew ? `${renew} to renew` : "No package ends soon"}</span></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {!!view?.accounts.length && <details open={renew > 0}><summary style={{ marginTop: 12, minHeight: 44, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>All approved businesses ({view.accounts.length})</summary>
      <div style={{ overflowX: "auto" }}><table className="biz-rates" style={{ maxWidth: "none", fontSize: 16 }}><thead><tr><th scope="col">Business</th><th scope="col" style={{ textAlign: "left" }}>Package year</th><th scope="col" style={{ textAlign: "left" }}>Promotion still to do</th><th scope="col">Page opened, 30 days</th><th scope="col">Call or WhatsApp, 30 days</th></tr></thead><tbody>{view.accounts.map((a) => <tr key={a.id}><th scope="row"><button type="button" onClick={() => onOpen(a.id)} style={{ border: 0, background: "none", padding: "6px 0", font: "inherit", fontWeight: 700, color: "#1a4d2e", textDecoration: "underline", cursor: "pointer", textAlign: "left" }}>{a.name}</button><br />{a.packageName}</th><th scope="col" style={{ color: a.daysLeft !== null && a.daysLeft <= 30 ? "#991b1b" : undefined }}>{ends(a)}</th><th scope="col">{a.counts.length ? due(a).map((c) => `${c.allowed - c.done} × ${c.name}`).join(", ") || "All done" : "Nothing in the package"}</th><td>{a.reach.month.page}</td><td>{a.reach.month.call + a.reach.month.whatsapp}</td></tr>)}</tbody></table></div></details>}
  </section>;
}
/** The bazaar page of the office: what waits for review, the companies with products and the other sellers. */
export function BazaarOffice({ version, onOpen }: { version: number; onOpen: (businessId: string, name: string) => void }) {
  const { view, error, setError, load } = useOffice(version), [busy, setBusy] = useState(""), [refuse, setRefuse] = useState(""), [note, setNote] = useState("");
  const review = async (id: string, status: "approved" | "rejected") => { if (status === "rejected" && note.trim().length < 3) return setError("Write a short reason for the business."); setBusy(id); setError(""); try { await reviewItem(id, status, status === "rejected" ? note.trim() : ""); setRefuse(""); setNote(""); await load(); } catch (e: any) { setError(e?.message || "This did not work. Refresh and try again."); } finally { setBusy(""); } };
  if (view && !view.ready) return <p>The bazaar is not switched on yet.</p>;
  const shops = view?.accounts.filter((a) => a.itemsAllowed || a.itemsUsed) || [];
  return <section id="bazaar-office" className="aea-self aea-self__card">
    <div className="aea-self__head" style={{ marginBottom: 0 }}><h3>Products to review</h3><span>{!view ? "Loading..." : view.waiting.length ? `${view.waiting.length} ${view.waiting.length === 1 ? "item waits" : "items wait"} for review` : "No item waits for review"}</span></div>
    {error && <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p>}
    {!!view?.waiting.length && <ul className="shop-own" style={{ marginTop: 16 }}>{view.waiting.map((i) => <li key={i.id} className="aea-self__card">{i.photos[0] ? <a href={i.photos[0]} target="_blank" rel="noreferrer"><img src={i.photos[0]} alt={`${i.title}, main photo`} /></a> : <span className="shop-own__none" aria-hidden />}
      <div><h4 dir="auto" style={{ marginTop: 0 }}>{i.title}</h4><p><strong>{i.businessName}</strong><br />{priceText(i)}{i.price && i.priceNote ? ` ${i.priceNote}` : ""}, {sectionName(i.section)}</p>{i.description && <p dir="auto" style={{ whiteSpace: "pre-line" }}>{i.description}</p>}{i.details.length > 0 && <p>{i.details.map((d) => `${d.label}: ${d.value}`).join(", ")}</p>}
        {i.photos.length > 1 && <p>Other photos: {i.photos.slice(1).map((p, n) => <span key={p}>{n > 0 && ", "}<a href={p} target="_blank" rel="noreferrer">{n + 2}</a></span>)}</p>}
        {refuse === i.id && <label style={{ marginTop: 12 }}>Reason for the business<input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
        <div className="aea-self__actions" style={{ marginTop: 12 }}>{refuse === i.id ? <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(i.id, "rejected")}>Confirm</button><button type="button" className="aea-self__button aea-self__button--plain" onClick={() => { setRefuse(""); setNote(""); setError(""); }}>Cancel</button></> : <><button type="button" className="aea-self__button" disabled={!!busy} onClick={() => void review(i.id, "approved")}>Approve</button><button type="button" className="aea-self__button aea-self__button--plain" disabled={!!busy} onClick={() => { setRefuse(i.id); setNote(""); }}>Do not approve</button></>}</div></div></li>)}</ul>}
    {shops.length > 0 && <details open><summary style={{ marginTop: 12, minHeight: 44, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>Companies with products ({shops.length})</summary>
      <div style={{ overflowX: "auto" }}><table className="biz-rates" style={{ maxWidth: "none", fontSize: 16 }}><thead><tr><th scope="col">Company</th><th scope="col">Products</th><th scope="col">Opened</th><th scope="col">Contacted</th><th scope="col">Change</th></tr></thead><tbody>{shops.map((a) => <tr key={a.id}><th scope="row"><strong dir="auto">{a.name}</strong><br />{a.packageName}</th><td>{a.itemsUsed} of {a.itemsAllowed}</td><td>{a.opens}</td><td>{a.contacts}</td><td><button type="button" className="aea-self__button aea-self__button--plain" aria-label={`Products of ${a.name}`} onClick={() => onOpen(a.id, a.name)}>Products</button></td></tr>)}</tbody></table></div></details>}
    {!!view?.sellers.length && <details open><summary style={{ marginTop: 12, minHeight: 44, cursor: "pointer", color: "#1a4d2e", fontWeight: 700 }}>Sellers without a company ({view.sellers.length})</summary>
      <div style={{ overflowX: "auto" }}><table className="biz-rates" style={{ maxWidth: "none", fontSize: 16 }}><thead><tr><th scope="col">Seller</th><th scope="col" style={{ textAlign: "left" }}>Listing</th><th scope="col">Products</th><th scope="col">Change</th></tr></thead><tbody>{view.sellers.map((x) => <tr key={x.id}><th scope="row"><strong dir="auto">{x.name}</strong><br />{x.phone}, {x.city}</th><th scope="col" style={{ color: x.blocked ? "#991b1b" : undefined }}>{x.blocked ? "Closed by the office" : [x.member ? `Member ${x.memberNo}` : "Not a member", x.endsOn ? `paid until ${offerDay(x.endsOn)}` : x.member ? "" : "not paid yet", x.paying ? "payment waits in Finance" : ""].filter(Boolean).join(", ")}</th><td>{x.items}</td><td><button type="button" className="aea-self__button aea-self__button--plain" disabled={!!busy} onClick={() => { if (x.blocked || window.confirm(`Close ${x.name}? The products leave the website.`)) { setBusy(x.id); closeSeller(x.id, !x.blocked).then(load).catch((e) => setError(e?.message || "This did not work.")).finally(() => setBusy("")); } }}>{x.blocked ? "Open again" : "Close"}</button></td></tr>)}</tbody></table></div></details>}
    {view && !view.sellers.length && !shops.length && <p>No seller yet.</p>}
  </section>;
}
/** The products of one company. */
export function BusinessItems({ businessId, onChange }: { businessId: string; onChange: () => void }) {
  const [a, setA] = useState<ShopAccount | null>(null), [error, setError] = useState(""), load = useCallback(async () => { setA((await fetchShopAccount(businessId)).account); }, [businessId]);
  useEffect(() => { load().catch((e) => setError(e?.message || "The products could not be loaded.")); }, [load]);
  return a ? <ShopManager a={a} side="admin" reload={async () => { await load(); onChange(); }} /> : error ? <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p> : <p role="status">Loading...</p>;
}

/** One business: owner, dates, promotion done, and its items. */
export function BusinessShopAdmin({ businessId, onChange }: { businessId: string; onChange: () => void }) {
  const [view, setView] = useState<{ account: ShopAccount; owner: string; ownerName: string; rates: PromoRate[] } | null>(null), [form, setForm] = useState({ owner: "", startsOn: "", endsOn: "" }), [work, setWork] = useState({ kind: "", title: "", link: "", doneOn: today() }), [note, setNote] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const v = await fetchShopAccount(businessId); setView(v); setForm({ owner: v.owner, startsOn: v.account.startsOn || "", endsOn: v.account.endsOn || "" }); }, [businessId]);
  useEffect(() => { load().catch((e) => setError(e?.message || "The shop could not be loaded.")); }, [load]);
  const refresh = async () => { await load(); onChange(); };
  const act = async (job: () => Promise<unknown>, done: string) => { setBusy(true); setError(""); setNote(""); try { await job(); await refresh(); setNote(done); } catch (e: any) { setError(e?.message || "This did not work. Please try again."); } finally { setBusy(false); } };
  if (!view) return error ? <p role="alert" className="aea-self__notice aea-self__notice--error">{error}</p> : <p role="status">Loading...</p>;
  const a = view.account;
  const start = (day: string) => { const end = day ? new Date(Date.UTC(Number(day.slice(0, 4)) + 1, Number(day.slice(5, 7)) - 1, Number(day.slice(8)) - 1)).toISOString().slice(0, 10) : ""; setForm({ ...form, startsOn: day, endsOn: end }); };
  return <div className="aea-self" style={{ display: "grid", gap: 26 }}>
    {note && <p role="status" className="aea-self__notice" style={{ margin: 0 }}>{note}</p>}{error && <p role="alert" className="aea-self__notice aea-self__notice--error" style={{ margin: 0 }}>{error}</p>}
    <form className="aea-self__card" onSubmit={(e) => { e.preventDefault(); void act(() => saveShopAccount(businessId, { owner: form.owner.trim(), startsOn: form.startsOn || null, endsOn: form.endsOn || null }), "Saved."); }}>
      <h4>Owner and package year</h4><p>The owner signs in at anjumanearaian.org/business/my-shop with this email, or in the member portal with this member number.</p>
      <div className="aea-self__grid"><label className="aea-self__wide">Owner's email or member number{view.ownerName ? ` (${view.ownerName})` : ""}<input maxLength={200} value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} /></label><label>First day<input type="date" value={form.startsOn} onChange={(e) => start(e.target.value)} /></label><label>Last day<input type="date" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></label></div>
      <div className="aea-self__actions"><button className="aea-self__button" disabled={busy}>Save</button></div></form>
    <section className="aea-self__card"><h4>Social media work</h4>
      {a.counts.length ? <ul className="shop-counts">{a.counts.map((c) => <li key={c.key}><strong>{c.done} of {c.allowed} done</strong>{c.name}</li>)}</ul> : <p>The {a.packageName} package has no social media work. Set it in Settings, Fees.</p>}
      <form className="aea-self__grid" onSubmit={(e) => { e.preventDefault(); if (!work.kind) return setError("Choose the kind of work."); void act(() => addPromotion(businessId, work), "Added to the record.").then(() => setWork({ kind: "", title: "", link: "", doneOn: today() })); }}>
        <label>Work that was published<select value={work.kind} onChange={(e) => setWork({ ...work, kind: e.target.value })}><option value="">Select</option>{view.rates.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></label><label>Date<input type="date" max={today()} required value={work.doneOn} onChange={(e) => setWork({ ...work, doneOn: e.target.value })} /></label>
        <label>Title (optional)<input maxLength={120} value={work.title} onChange={(e) => setWork({ ...work, title: e.target.value })} /></label><label>Link of the post (optional)<input type="url" maxLength={500} placeholder="https://" value={work.link} onChange={(e) => setWork({ ...work, link: e.target.value })} /></label>
        <div className="aea-self__wide"><button className="aea-self__button" disabled={busy}>Add to the record</button></div></form>
      {a.promotions.length > 0 && <ul style={{ margin: "16px 0 0", padding: 0, listStyle: "none" }}>{a.promotions.map((p) => <li key={p.id} style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center", borderTop: "1px solid #dbe5de", padding: "6px 0" }}><span style={{ flex: "1 1 260px" }}>{offerDay(p.doneOn)}: {view.rates.find((r) => r.key === p.kind)?.name || p.kind}{p.title ? `, ${p.title}` : ""}</span>{p.link && <a href={p.link} target="_blank" rel="noreferrer">Open</a>}<button type="button" disabled={busy} style={{ minHeight: 44, border: 0, background: "none", font: "inherit", fontWeight: 700, color: "#1a4d2e", textDecoration: "underline", cursor: "pointer" }} onClick={() => { if (window.confirm("Remove this entry?")) void act(() => removePromotion(p.id), "Removed."); }}>Remove</button></li>)}</ul>}</section>
    <ReachReport a={a} send />
  </div>;
}
