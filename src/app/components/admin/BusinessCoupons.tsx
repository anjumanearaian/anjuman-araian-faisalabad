// GOV-03/05/07: the card and the discount coupons of one business, for the office.
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Coupon, CouponState } from "../../../../backend/lib/businessExtras";
import { CouponDesk } from "../coupons/CouponDesk";
import { deleteCoupon, fetchCoupons, saveCoupon, type Business, type CouponInput, useSponsorshipPackages } from "../../lib/businessStore";
import { BusinessCardPicture, CouponPicture } from "../BusinessPictures";
import { offerDay } from "../Offers";

const GREEN = "#1a4d2e";
const field: React.CSSProperties = { display: "grid", gap: 6, color: GREEN, fontWeight: 700, fontSize: 14, minWidth: 0 }, input: React.CSSProperties = { width: "100%", boxSizing: "border-box", minHeight: 44, padding: "9px 12px", border: "1px solid #7e8f85", borderRadius: 8, font: "inherit", fontSize: 16, fontWeight: 400, color: "#222", background: "white" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 16px", borderRadius: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, font: "inherit", fontWeight: 700, cursor: "pointer" };
const day = (add: number) => new Date(Date.now() + 5 * 3600e3 + add * 864e5).toISOString().slice(0, 10);
const LABEL: Record<CouponState, string> = { open: "Open now", not_started: "Starts later", ended: "Ended", closed: "Closed" };
type Row = Coupon & { state: CouponState };

export function BusinessCoupons({ business }: { business: Business }) {
  const p = useSponsorshipPackages()[business.sponsorshipPackage];
  const [view, setView] = useState<{ ready: boolean; allowed: boolean; approved: boolean; coupons: Row[] } | null>(null), [draft, setDraft] = useState<(CouponInput & { id?: string }) | null>(null), [shown, setShown] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [changes, setChanges] = useState(0);
  const load = () => fetchCoupons(business.id).then(setView).catch((e) => setError(e?.message || "The coupons could not be loaded."));
  useEffect(() => { void load(); }, [business.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (c: CouponInput & { id?: string }) => {
    if (c.title.trim().length < 3 || !c.discount.trim()) return setError("Write the discount and what it is for.");
    if (c.endsOn < c.startsOn) return setError("The last day cannot be before the first day.");
    setBusy(true); setError("");
    try { const done = await saveCoupon(business.id, c); setDraft(null); setShown(done.code); setChanges((n) => n + 1); await load(); } catch (e: any) { setError(e?.message || "The coupon could not be saved."); } finally { setBusy(false); }
  };
  const remove = async (c: Row) => {
    if (!window.confirm(`Delete the coupon "${c.discount}, ${c.title}" (${c.code})? Numbers that customers already have stop working. A coupon that was used at the shop cannot be deleted.`)) return;
    setBusy(true); setError("");
    try { await deleteCoupon(business.id, c.id); setShown(""); setChanges((n) => n + 1); await load(); } catch (e: any) { setError(e?.message || "The coupon could not be deleted."); } finally { setBusy(false); }
  };
  const input4 = (c: Row): CouponInput & { id: string } => ({ id: c.id, discount: c.discount, title: c.title, terms: c.terms, membersOnly: c.membersOnly, popup: c.popup, startsOn: c.startsOn, endsOn: c.endsOn, active: c.active });
  const set = (part: Partial<CouponInput>) => setDraft((d) => d && { ...d, ...part });
  const tick = (key: "membersOnly" | "popup", label: string) => <label style={{ display: "flex", gap: 9, alignItems: "center", minHeight: 40, fontSize: 15 }}><input type="checkbox" checked={draft![key]} onChange={(e) => set({ [key]: e.target.checked })} style={{ width: 20, height: 20 }} />{label}</label>;
  return <div style={{ display: "grid", gap: 26, fontSize: 15, color: "#26332b" }}>
    <section><h3 style={{ color: GREEN, margin: "0 0 12px", fontSize: 18 }}>Business card</h3><BusinessCardPicture b={business} p={p} /></section>
    <section><div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}><h3 style={{ color: GREEN, margin: 0, fontSize: 18 }}>Discount coupons</h3>{view?.ready && view.allowed && !draft && <button type="button" style={btn} onClick={() => { setError(""); setDraft({ discount: "", title: "", terms: "", membersOnly: true, popup: false, startsOn: day(0), endsOn: day(30), active: true }); }}><Plus size={17} aria-hidden />Add coupon</button>}</div>
      {error && <p role="alert" style={{ background: "#fde8e6", color: "#8f1d12", borderRadius: 8, padding: "10px 12px" }}>{error}</p>}
      {!view && !error && <p role="status">Loading coupons...</p>}
      {view && !view.ready && <p>Coupons are not switched on yet.</p>}
      {view?.ready && !view.allowed && <p>The {p?.name || "chosen"} package has no coupons. Change the package of this business, or allow coupons for the package in Settings, Fees.</p>}
      {view?.ready && view.allowed && !view.approved && <p>Coupons show on the website after this business is approved.</p>}
      {draft && <form onSubmit={(e) => { e.preventDefault(); void save(draft); }} style={{ display: "grid", gap: 14, border: "1px solid #d9dfd9", borderRadius: 10, padding: 16, marginBottom: 16 }}>
        {business.discountOffer && <p style={{ margin: 0 }}>The business wrote: <span dir="auto">{business.discountOffer}</span></p>}
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,200px),1fr))" }}>
          <label style={field}>Discount<input style={input} maxLength={30} placeholder="10% off" value={draft.discount} onChange={(e) => set({ discount: e.target.value })} /></label>
          <label style={field}>On what<input style={input} maxLength={100} placeholder="All bed sheets" value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
          <label style={field}>First day<input style={input} type="date" required value={draft.startsOn} onChange={(e) => set({ startsOn: e.target.value })} /></label>
          <label style={field}>Last day<input style={input} type="date" required value={draft.endsOn} onChange={(e) => set({ endsOn: e.target.value })} /></label></div>
        <label style={field}>Conditions (optional)<textarea style={{ ...input, resize: "vertical" }} rows={2} maxLength={500} value={draft.terms} onChange={(e) => set({ terms: e.target.value })} /></label>
        <div>{tick("membersOnly", "Only for Anjuman members")}{tick("popup", "Show in the pop-up when people open the website")}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="submit" disabled={busy} style={{ ...btn, background: GREEN, color: "white" }}>{busy ? "Saving..." : "Save coupon"}</button><button type="button" style={btn} onClick={() => setDraft(null)}>Cancel</button></div></form>}
      {view?.ready && !view.coupons.length && !draft && view.allowed && <p>No coupon yet. The code and the picture with its scan code are made by themselves when you add one.</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>{view?.coupons.map((c) => <li key={c.id} style={{ border: "1px solid #d9dfd9", borderRadius: 10, padding: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}><div style={{ minWidth: 0 }}><strong dir="auto">{c.discount}, {c.title}</strong><p style={{ margin: "4px 0 0", lineHeight: 1.6 }}>{c.code}. {LABEL[c.state]}, {offerDay(c.startsOn)} to {offerDay(c.endsOn)}. {c.membersOnly ? "Members only" : "For everyone"}.{c.popup ? " In the pop-up." : ""} Opened {c.opens} times.</p></div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><button type="button" style={btn} aria-expanded={shown === c.code} onClick={() => setShown(shown === c.code ? "" : c.code)}>{shown === c.code ? "Hide picture" : "Picture and share"}</button><button type="button" style={btn} onClick={() => { setError(""); setDraft(input4(c)); }}>Edit</button><button type="button" disabled={busy} style={btn} onClick={() => void save({ ...input4(c), active: !c.active })}>{c.active ? "Close" : "Open again"}</button><button type="button" disabled={busy} style={{ ...btn, borderColor: "#b42318", color: "#b42318" }} aria-label={`Delete coupon ${c.code}`} onClick={() => void remove(c)}><Trash2 size={16} aria-hidden />Delete</button></div></div>
        {shown === c.code && <div style={{ marginTop: 16 }}><CouponPicture c={c} business={{ name: business.businessName, logoUrl: business.logoUrl || null, iconUrl: business.iconUrl, city: business.city, stars: p?.stars || 0 }} /></div>}</li>)}</ul>
    </section>
    {Boolean(view?.coupons.length) && <CouponDesk key={changes} businessId={business.id} side="office" />}</div>;
}
