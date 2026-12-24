// GOV-03/14: the page of one thing for sale: photos, price, details, and a direct line to the seller.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { priceText, sectionName, sectionOf, type ItemPage, type PublicItem } from "../../../backend/lib/shopTypes";
import { shortCode } from "../../../backend/lib/shortCodes";
import { BusinessLogo } from "../components/BusinessLogo";
import { PackageMarks } from "../components/PackageCards";
import { ShareBox } from "../components/ShareBox";
import { ItemCards } from "../components/shop/ShopItems";
import { useSponsorshipPackages } from "../lib/businessStore";
import { countContact, fetchItem } from "../lib/shopStore";
import { setPageMeta } from "../lib/pageMeta";
import { whatsappLinkFor } from "../lib/whatsapp";
import "../../styles/shop.css";

export function ShopItemPage() {
  const { slug = "" } = useParams(), packages = useSponsorshipPackages(), [found, setFound] = useState<{ item: ItemPage; more: PublicItem[] } | "missing" | null>(null), [photo, setPhoto] = useState(0);
  useEffect(() => { let live = true; setFound(null); setPhoto(0); fetchItem(slug).then((r) => live && setFound(r)).catch(() => live && setFound("missing")); return () => { live = false; }; }, [slug]);
  useEffect(() => {
    if (!found) return;
    if (found === "missing") return setPageMeta({ title: "Item not found", description: "This item is not on the website.", path: "/business", index: false });
    const x = found.item, summary = (x.description || `${x.title}, ${priceText(x)}, sold by ${x.business.name}, ${x.business.city}.`).replace(/\s+/g, " ").slice(0, 158), service = sectionOf(x.section)?.service;
    return setPageMeta({ title: x.title, description: summary, path: `/item/${x.slug}`, image: x.photos[0], index: !x.sold, data: { "@type": service ? "Service" : "Product", name: x.title, description: summary, category: sectionName(x.section), ...(x.photos.length ? { image: x.photos.map((p) => new URL(p, "https://anjumanearaian.org").href) } : {}), ...(service ? { provider: { "@type": "LocalBusiness", name: x.business.name } } : {}), ...(x.price ? { offers: { "@type": "Offer", price: x.price, priceCurrency: "PKR", url: `https://anjumanearaian.org/item/${x.slug}`, availability: x.sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock", seller: { "@type": "Organization", name: x.business.name } } } : {}) } });
  }, [found]);
  if (!found) return <p role="status" style={{ minHeight: 320, display: "grid", placeItems: "center" }}>Loading item...</p>;
  if (found === "missing") return <section className="shop-page" style={{ textAlign: "center", minHeight: 260 }}><h1>This item is not on the website</h1><p>It may have been removed, or the link is not complete.</p><Link to="/business?show=shop" className="shop-btn">See what is for sale</Link></section>;
  const x = found.item, service = sectionOf(x.section)?.service, hello = `Assalam-o-Alaikum, I am interested in "${x.title}" (${priceText(x)}).\nhttps://anjumanearaian.org/item/${x.slug}`;
  const chat = whatsappLinkFor(x.business.whatsapp, hello), details = [...(x.condition ? [{ label: "Condition", value: x.condition === "new" ? "New" : "Used" }] : []), ...x.details];
  return <div className="shop-page">
    <nav aria-label="Breadcrumb"><Link to="/business">Business Community</Link> › <Link to={`/business?show=shop&kind=${x.section}`}>{sectionName(x.section)}</Link></nav>
    <div className="shop-item">
      {x.photos.length > 0 && <div className="shop-item__photos"><a href={x.photos[photo]} target="_blank" rel="noreferrer" aria-label="Open the photo"><img src={x.photos[photo]} alt={`${x.title}, photo ${photo + 1}`} /></a>
        {x.photos.length > 1 && <div className="shop-item__thumbs">{x.photos.map((p, i) => <button type="button" key={p} aria-label={`Photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}><img src={p} alt="" loading="lazy" /></button>)}</div>}</div>}
      <div className="shop-item__info">
        <h1 dir="auto">{x.title}</h1>
        <p className="shop-item__price">{x.sold ? (service ? "Not available now" : "Sold") : priceText(x)}{!x.sold && x.price && x.priceNote ? <small dir="auto"> {x.priceNote}</small> : null}</p>
        {!x.sold && <div className="shop-item__actions">{chat && <a className="shop-btn shop-btn--chat" href={chat} target="_blank" rel="noreferrer" onClick={() => countContact(x.slug)}><MessageCircle size={19} aria-hidden />{service ? "Ask on WhatsApp" : "Order on WhatsApp"}</a>}<a className="shop-btn" href={`tel:${x.business.phone}`} onClick={() => countContact(x.slug)}><Phone size={18} aria-hidden />{x.business.phone}</a></div>}
        {details.length > 0 && <dl>{details.map((d) => <div key={d.label}><dt dir="auto">{d.label}</dt><dd dir="auto">{d.value}</dd></div>)}</dl>}
        <Link to={`/business/${x.business.slug}`} className="shop-seller"><BusinessLogo name={x.business.name} logo={x.business.logoUrl} icon={x.business.iconUrl} size={60} max={100} label={false} /><span><strong dir="auto">{x.business.name}</strong><span><MapPin size={15} aria-hidden /> {x.business.city}</span><PackageMarks p={packages[x.business.packageKey]} small /></span></Link>
      </div></div>
    {x.description && <section><h2>{service ? "About this service" : "Description"}</h2><p className="shop-item__text" dir="auto">{x.description}</p></section>}
    <p className="shop-safe">You deal directly with the seller. See the item and its papers before you pay. The Anjuman does not take the payment and does not guarantee the item.</p>
    {!x.sold && <ShareBox picture={{ title: x.title, label: priceText(x), date: x.business.name, place: x.business.city, image: x.photos[0], code: shortCode(x.id), action: service ? "Scan to see this service" : "Scan to see this item" }} photos={x.photos} />}
    {found.more.length > 0 && <section><h2>More to see</h2><ItemCards list={found.more} /></section>}
  </div>;
}
