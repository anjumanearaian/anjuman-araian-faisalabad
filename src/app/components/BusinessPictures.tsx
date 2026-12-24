// GOV-03/14: shows a business card or a coupon picture, with buttons to save and share it.
import { useEffect, useRef, useState } from "react";
import { Download, Facebook, MessageCircle } from "lucide-react";
import { cardStyle, isTopPackage, type BusinessFee } from "../../../backend/lib/membershipFees";
import { businessSlug } from "../../../backend/lib/businessLinks";
import type { PublicOffer } from "../../../backend/lib/businessExtras";
import { drawBusinessCard, drawCoupon, savePicture, SITE, type CardData, type CouponData } from "../lib/businessCardImage";
import type { Business } from "../lib/businessStore";

const GREEN = "#1a4d2e";
const button: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 44, padding: "0 16px", borderRadius: 8, border: 0, background: GREEN, color: "white", font: "inherit", fontWeight: 700, fontSize: 15, textDecoration: "none", cursor: "pointer" };

function Picture({ data, draw, label, file, link, message, width, personal }: { data: any; draw: (c: HTMLCanvasElement, d: any) => Promise<unknown>; label: string; file: string; link: string; message: string; width: number; /** Not for Facebook. */ personal?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [error, setError] = useState(""), key = JSON.stringify(data);
  useEffect(() => { let live = true; const sheet = document.createElement("canvas"); draw(sheet, JSON.parse(key)).then(() => { const c = ref.current; if (!live || !c) return; c.width = sheet.width; c.height = sheet.height; c.getContext("2d")!.drawImage(sheet, 0, 0); }).catch((e) => live && setError(e?.message || "The picture could not be made.")); return () => { live = false; }; }, [key, draw]);
  return <div style={{ maxWidth: width, minWidth: 0 }}>
    <canvas ref={ref} role="img" aria-label={label} style={{ display: "block", width: "100%", height: "auto", borderRadius: 14, boxShadow: "0 14px 34px rgba(0,0,0,.22)" }} />
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
      <button type="button" style={button} onClick={() => ref.current && savePicture(ref.current, file).catch((e) => setError(e?.message || "The picture could not be saved."))}><Download size={17} aria-hidden />Save picture</button>
      <a style={{ ...button, background: "#15803d" }} href={`https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden />WhatsApp</a>
      {!personal && <a style={{ ...button, background: "#1d4ed8" }} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer"><Facebook size={17} aria-hidden />Facebook</a>}
    </div>{error && <p role="alert" style={{ color: "#991b1b" }}>{error}</p>}</div>;
}
export function BusinessCardPicture({ b, p }: { b: Business; p?: BusinessFee }) {
  const slug = businessSlug(b), style = cardStyle(p);
  const data: CardData = { name: b.businessName, owner: b.ownerName, category: b.category, city: b.city, phone: b.phone, website: b.website, logoUrl: b.logoUrl, iconUrl: b.iconUrl, slug, packageName: p?.name || "", stars: p?.stars || 0, approved: Boolean(p?.approvedMark), establishedYear: b.establishedYear, style };
  return <Picture data={data} draw={drawBusinessCard} width={560} label={`Business card of ${b.businessName}, ${b.phone}, ${b.city}`} file={`${slug}-card.png`} link={`${SITE}/business/${slug}`} message={`${b.businessName}, ${b.category}, ${b.city}`} />;
}
export type CouponLike = Pick<PublicOffer, "code" | "discount" | "title" | "endsOn" | "membersOnly">;
export function CouponPicture({ c, business, ticket }: { c: CouponLike; ticket?: { serial: string; name: string }; business: { name: string; logoUrl: string | null; iconUrl?: string | null; city: string; stars: number } }) {
  const data: CouponData = { code: c.code, discount: c.discount, title: c.title, endsOn: c.endsOn, membersOnly: c.membersOnly, business: { name: business.name, logoUrl: business.logoUrl, iconUrl: business.iconUrl, city: business.city, stars: business.stars }, gold: isTopPackage(business), ticket };
  if (ticket) return <Picture data={data} draw={drawCoupon} width={420} personal label={`Coupon number ${ticket.serial}: ${c.discount}, ${c.title}, at ${business.name}`} file={`${ticket.serial}.png`} link={`${SITE}/coupon/${ticket.serial}`} message={`My coupon: ${c.discount} at ${business.name}. Number ${ticket.serial}.`} />;
  return <Picture data={data} draw={drawCoupon} width={420} label={`Coupon ${c.code}: ${c.discount}, ${c.title}, at ${business.name}`} file={`${c.code}.png`} link={`${SITE}/offer/${c.code}`} message={`${c.discount} at ${business.name}. ${c.title}. Coupon ${c.code}.`} />;
}
