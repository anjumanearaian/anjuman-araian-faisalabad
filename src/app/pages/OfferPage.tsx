// GOV-03/14: what a scanned coupon shows. The shop sees here whether the coupon is open today.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { CircleCheck, CircleX } from "lucide-react";
import type { PublicOffer } from "../../../backend/lib/businessExtras";
import { CouponPicture } from "../components/BusinessPictures";
import { offerDay } from "../components/Offers";
import { fetchOffer } from "../lib/businessStore";
import { setPageMeta } from "../lib/pageMeta";

const GREEN = "#1a4d2e";
const wide: React.CSSProperties = { maxWidth: 1000, margin: "0 auto", padding: "36px 20px 64px" }, btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", minHeight: 46, padding: "0 18px", borderRadius: 8, background: GREEN, color: "white", fontWeight: 700, textDecoration: "none" };
export function OfferPage() {
  const { code = "" } = useParams(), [offer, setOffer] = useState<PublicOffer | null | "missing">(null);
  useEffect(() => { let live = true; setOffer(null); fetchOffer(code).then((r) => live && setOffer(r.offer)).catch(() => live && setOffer("missing")); return () => { live = false; }; }, [code]);
  useEffect(() => { if (offer) return offer === "missing" ? setPageMeta({ title: "Coupon not found", description: "No coupon has this code.", path: "/business", index: false }) : setPageMeta({ title: `${offer.discount} at ${offer.business.name}`, description: `${offer.title}. Until ${offerDay(offer.endsOn)}.`, path: `/offer/${offer.code}`, image: offer.business.logoUrl, index: false }); }, [offer]);
  if (!offer) return <p role="status" style={{ minHeight: 320, display: "grid", placeItems: "center", color: "#555" }}>Checking the coupon...</p>;
  if (offer === "missing") return <section style={{ ...wide, textAlign: "center" }}><h1 style={{ color: "#991b1b", fontSize: 28 }}>No coupon has this code</h1><p style={{ fontSize: 16, lineHeight: 1.7 }}>Check the code {code.toUpperCase().slice(0, 20)}, or see the offers that are open now.</p><Link to="/updates?section=offers" style={btn}>Open offers</Link></section>;
  const open = offer.state === "open", why = { open: "This coupon is open today", not_started: `This coupon starts on ${offerDay(offer.startsOn)}`, ended: `This coupon ended on ${offerDay(offer.endsOn)}`, closed: "This coupon is closed" }[offer.state], Mark = open ? CircleCheck : CircleX;
  return <section style={wide}><div style={{ display: "grid", gap: 36, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", alignItems: "start" }}>
    <div style={{ minWidth: 0 }}>
      <p role="status" style={{ display: "flex", gap: 10, alignItems: "center", margin: "0 0 22px", padding: "14px 16px", borderRadius: 10, background: open ? "#e2f3e7" : "#fde8e6", color: open ? "#14532d" : "#8f1d12", fontWeight: 700, fontSize: 18 }}><Mark size={26} aria-hidden style={{ flex: "none" }} />{why}</p>
      <h1 dir="auto" style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: "clamp(38px,8vw,60px)", lineHeight: 1.1, margin: 0, overflowWrap: "anywhere" }}>{offer.discount}</h1>
      <p dir="auto" style={{ fontSize: 21, lineHeight: 1.5, margin: "10px 0 4px", color: "#26332b" }}>{offer.title}</p>
      <p style={{ fontSize: 17, margin: "0 0 20px" }}><Link to={`/business/${offer.business.slug}`} style={{ color: GREEN, fontWeight: 700 }}>{offer.business.name}</Link>, {offer.business.city}</p>
      <dl style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: "10px 18px", margin: 0, fontSize: 16, lineHeight: 1.6, color: "#26332b" }}>
        <dt>Coupon code</dt><dd style={{ margin: 0, fontWeight: 700, letterSpacing: 1 }}>{offer.code}</dd><dt>Dates</dt><dd style={{ margin: 0 }}>{offerDay(offer.startsOn)} to {offerDay(offer.endsOn)}</dd>
        <dt>Who can use it</dt><dd style={{ margin: 0 }}>{offer.membersOnly ? "Members of the Anjuman. Show your member card; the shop can scan its code to check it." : "Everyone. Show this coupon at the shop."}</dd>{offer.terms && <><dt>Conditions</dt><dd dir="auto" style={{ margin: 0, whiteSpace: "pre-line" }}>{offer.terms}</dd></>}</dl>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 24 }}><Link to={`/business/${offer.business.slug}`} style={btn}>Open the business page</Link>{offer.membersOnly && <Link to="/member/register" style={{ ...btn, background: "white", color: GREEN, border: `1px solid ${GREEN}` }}>Become a member</Link>}</div>
    </div>
    {open && <CouponPicture c={offer} business={offer.business} />}</div></section>;
}
