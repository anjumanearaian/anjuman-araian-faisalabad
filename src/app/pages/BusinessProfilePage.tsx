// GOV-03/14: the page of one directory business: about, history, contact, photos, card and open coupons.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Globe, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { PublicOffer } from "../../../backend/lib/businessExtras";
import type { PublicItem } from "../../../backend/lib/shopTypes";
import { ItemCards } from "../components/shop/ShopItems";
import { BusinessLogo } from "../components/BusinessLogo";
import { BusinessCardPicture } from "../components/BusinessPictures";
import { OfferCards } from "../components/Offers";
import { PackageMarks } from "../components/PackageCards";
import { BusinessSocial } from "../components/SocialIcons";
import { fetchBusinessProfile, useSponsorshipPackages, type Business } from "../lib/businessStore";
import { readBusinessSocial } from "../lib/businessSocial";
import { countPress } from "../lib/shopStore";
import { setPageMeta } from "../lib/pageMeta";
import { whatsappLinkFor } from "../lib/whatsapp";

const GREEN = "#1a4d2e", GOLD = "#c8a04a";
const h2: React.CSSProperties = { color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 10px" }, text: React.CSSProperties = { color: "#36423b", fontSize: 16, lineHeight: 1.8, margin: 0, whiteSpace: "pre-line", overflowWrap: "anywhere" };
const action: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 46, padding: "0 18px", borderRadius: 8, background: GREEN, color: "white", fontWeight: 700, fontSize: 15, textDecoration: "none" };
const siteUrl = (v: string) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : "");

export function BusinessProfilePage() {
  const { slug = "" } = useParams(), packages = useSponsorshipPackages();
  const [found, setFound] = useState<{ business: Business; offers: PublicOffer[]; items: PublicItem[] } | null | "missing">(null);
  useEffect(() => { let live = true; setFound(null); fetchBusinessProfile(slug).then((r) => live && setFound(r)).catch(() => live && setFound("missing")); return () => { live = false; }; }, [slug]);
  useEffect(() => {
    if (!found) return;
    if (found === "missing") return setPageMeta({ title: "Business not found", description: "This business is not in the directory.", path: "/business", index: false });
    const b = found.business, summary = (b.description || `${b.businessName}, ${b.category}, ${b.city}.`).replace(/\s+/g, " ").slice(0, 158);
    return setPageMeta({ title: `${b.businessName}, ${b.city}`, description: summary, path: `/business/${b.slug}`, image: b.logoUrl, data: { "@type": "LocalBusiness", name: b.businessName, description: summary, url: `https://anjumanearaian.org/business/${b.slug}`, telephone: b.phone, address: { "@type": "PostalAddress", streetAddress: b.address, addressLocality: b.city }, ...(b.logoUrl ? { image: new URL(b.logoUrl, "https://anjumanearaian.org").href } : {}), ...(b.establishedYear ? { foundingDate: String(b.establishedYear) } : {}), sameAs: [siteUrl(b.website), ...readBusinessSocial(b.socialLinks).map((x) => x.url)].filter(Boolean) } });
  }, [found]);
  if (!found) return <p role="status" style={{ minHeight: 320, display: "grid", placeItems: "center", color: "#555" }}>Loading business...</p>;
  if (found === "missing") return <section style={{ maxWidth: 620, margin: "60px auto", padding: "0 20px", textAlign: "center" }}><h1 style={{ ...h2, fontSize: 28 }}>This business is not in the directory</h1><p style={text}>The listing may have been closed, or the link is not complete.</p><Link to="/business" style={{ ...action, marginTop: 18 }}>Open the business directory</Link></section>;
  const b = found.business, p = packages[b.sponsorshipPackage], chat = whatsappLinkFor(b.whatsapp), web = siteUrl(b.website), items = b.productsServices.split(/[,\n]/).map((x) => x.trim().replace(/\.$/, "")).filter(Boolean);
  return <div>
    <section style={{ background: GREEN, color: "white" }}><div style={{ maxWidth: 1100, margin: "0 auto", padding: "26px 20px 36px" }}>
      <nav aria-label="Breadcrumb" style={{ fontSize: 14, marginBottom: 20 }}><Link to="/" style={{ color: "#dce9e0" }}>Home</Link> › <Link to="/business" style={{ color: "#dce9e0" }}>Business Directory</Link></nav>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 22, alignItems: "center" }}>
        <BusinessLogo name={b.businessName} logo={b.logoUrl} icon={b.iconUrl} use="strip" size={124} max={230} border={`3px solid ${GOLD}`} />
        <div style={{ flex: "1 1 280px", minWidth: 0 }}><h1 dir="auto" style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(28px,5vw,42px)", lineHeight: 1.2, margin: 0, overflowWrap: "anywhere" }}>{b.businessName}</h1><p style={{ margin: "8px 0 12px", color: "#e3eee7", fontSize: 16 }}>{[b.category, b.city, b.establishedYear && `since ${b.establishedYear}`].filter(Boolean).join(", ")}</p>{(p?.stars > 0 || p?.approvedMark) && <span style={{ display: "inline-block", background: "white", borderRadius: 8, padding: "6px 12px" }}><PackageMarks p={p} /></span>}</div>
      </div></div></section>
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "28px 20px 64px", display: "grid", gap: 40 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}><a href={`tel:${b.phone}`} style={action} onClick={() => countPress(b.slug, "call")}><Phone size={17} aria-hidden />{b.phone}</a>{chat && <a href={chat} target="_blank" rel="noreferrer" onClick={() => countPress(b.slug, "whatsapp")} style={{ ...action, background: "#15803d" }}><MessageCircle size={17} aria-hidden />WhatsApp</a>}{web && <a href={web} target="_blank" rel="noreferrer nofollow" onClick={() => countPress(b.slug, "website")} style={{ ...action, background: "white", color: GREEN, border: `1px solid ${GREEN}` }}><Globe size={17} aria-hidden />Website</a>}<BusinessSocial text={b.socialLinks} name={b.businessName} /></div>
      {found.offers.length > 0 && <section><h2 style={h2}>Offers and discounts</h2><OfferCards list={found.offers} shop={false} /></section>}
      {b.discountOffer && <section style={{ borderTop: `3px solid ${GOLD}`, background: "#fbf7ea", padding: 18, borderRadius: "0 0 10px 10px" }}><h2 style={{ ...h2, fontSize: 19 }}>For Anjuman members</h2><p style={text} dir="auto">{b.discountOffer}</p></section>}
      <div className="biz-cols" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.15fr) minmax(0,1fr)", gap: 40, alignItems: "start" }}>
        <div style={{ display: "grid", gap: 32, minWidth: 0 }}>
          {b.description && <section><h2 style={h2}>About</h2><p style={text} dir="auto">{b.description}</p></section>}
          {b.history && <section><h2 style={h2}>History</h2><p style={text} dir="auto">{b.history}</p></section>}
          {items.length > 0 && <section><h2 style={h2}>Products and services</h2><ul style={{ ...text, margin: 0, paddingLeft: 22, listStyle: "disc" }}>{items.map((x, i) => <li key={i} dir="auto">{x}</li>)}</ul></section>}
          <section><h2 style={h2}>Contact</h2><ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10, ...text }}><li>{b.ownerName}</li><li style={{ display: "flex", gap: 8 }}><MapPin size={18} color={GREEN} style={{ marginTop: 5, flex: "none" }} aria-hidden /><span dir="auto">{b.address}, {b.city}</span></li>{b.email && <li style={{ display: "flex", gap: 8 }}><Mail size={18} color={GREEN} style={{ marginTop: 5, flex: "none" }} aria-hidden /><a href={`mailto:${b.email}`} style={{ color: GREEN }}>{b.email}</a></li>}</ul></section>
        </div>
        <section style={{ minWidth: 0 }}><h2 style={h2}>Business card</h2><BusinessCardPicture b={b} p={p} /></section>
      </div>
      {found.items?.length > 0 && <section><h2 style={h2}>In the Araian Bazaar</h2><ItemCards list={found.items} seller={false} /></section>}
      {b.additionalPhotos && b.additionalPhotos.length > 0 && <section><h2 style={h2}>Photos</h2><div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,210px),1fr))" }}>{b.additionalPhotos.map((src, i) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt={`${b.businessName}, photo ${i + 1}`} loading="lazy" style={{ display: "block", width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 10 }} /></a>)}</div></section>}
    </div>
    <style>{`@media(max-width:820px){.biz-cols{grid-template-columns:minmax(0,1fr)!important}}`}</style>
  </div>;
}
