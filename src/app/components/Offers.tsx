// GOV-03/14: open discount coupons of directory businesses. A coupon leaves the website by itself after its last day.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { PublicOffer } from "../../../backend/lib/businessExtras";
import { fetchOffers } from "../lib/businessStore";

const GREEN = "#1a4d2e", GOLD = "#c8a04a";
export const offerDay = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function useOffers() {
  const [offers, setOffers] = useState<PublicOffer[] | null>(null);
  useEffect(() => { let live = true; fetchOffers().then((r) => { if (live) setOffers(r.offers || []); }).catch(() => { if (live) setOffers([]); }); return () => { live = false; }; }, []);
  return offers;
}
export function OfferCards({ list, shop = true }: { list: PublicOffer[]; shop?: boolean }) {
  return <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))" }}>{list.map((c) => <li key={c.code} style={{ minWidth: 0 }}>
    <Link to={`/offer/${c.code}`} style={{ display: "flex", height: "100%", boxSizing: "border-box", background: "white", border: "1px solid #e3dcc8", borderRadius: 12, overflow: "hidden", textDecoration: "none", color: "#26332b" }}>
      <span style={{ flex: "0 0 104px", display: "grid", placeItems: "center", padding: 10, boxSizing: "border-box", background: GREEN, color: "#f7e3a8", borderRight: `3px dashed ${GOLD}`, fontFamily: "'Playfair Display', serif", fontWeight: 700, fontSize: c.discount.length > 8 ? 18 : 26, lineHeight: 1.15, textAlign: "center", overflowWrap: "anywhere" }} dir="auto">{c.discount}</span>
      <span style={{ display: "grid", gap: 4, alignContent: "center", padding: 14, minWidth: 0 }}>{shop && <strong style={{ color: GREEN, fontSize: 16, overflowWrap: "anywhere" }} dir="auto">{c.business.name}</strong>}<span style={{ fontSize: 15, lineHeight: 1.45 }} dir="auto">{c.title}</span><span style={{ fontSize: 14, color: "#5a665e" }}>{c.membersOnly ? "Members only" : "For everyone"}, until {offerDay(c.endsOn)}</span></span>
    </Link></li>)}</ul>;
}
/** A titled block that shows nothing at all while no coupon is open. */
export function OffersBlock({ limit, style }: { limit?: number; style?: React.CSSProperties }) {
  const offers = useOffers();
  if (!offers?.length) return null;
  return <section id="offers" aria-labelledby="offers-title" style={{ scrollMarginTop: 110, ...style }}><div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginBottom: 14 }}><h2 id="offers-title" style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 26, margin: 0 }}>Offers and discounts</h2>{limit && offers.length > limit && <Link to="/updates?section=offers" style={{ color: GREEN, fontWeight: 700, minHeight: 44, display: "inline-flex", alignItems: "center" }}>All {offers.length} offers</Link>}</div><OfferCards list={limit ? offers.slice(0, limit) : offers} /></section>;
}
