// GOV-03/14: the page of one thing for sale: photos, price, details, and a direct line to the seller.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { BadgeCheck, MapPin } from "lucide-react";
import { priceText, sectionName, sectionOf, type PublicItem, type ShownItem } from "../../../backend/lib/shopTypes";
import { shortCode } from "../../../backend/lib/shortCodes";
import { BusinessLogo } from "../components/BusinessLogo";
import { PackageMarks } from "../components/PackageCards";
import { ShareBox } from "../components/ShareBox";
import { AskSeller } from "../components/shop/AskSeller";
import { ItemCards } from "../components/shop/ShopItems";
import { useSponsorshipPackages } from "../lib/businessStore";
import { fetchItem } from "../lib/shopStore";
import { setPageMeta } from "../lib/pageMeta";
import "../../styles/shop.css";

export function ShopItemPage() {
  const { slug = "" } = useParams(), packages = useSponsorshipPackages(), [found, setFound] = useState<{ item: ShownItem; more: PublicItem[] } | "missing" | null>(null), [photo, setPhoto] = useState(0);
  useEffect(() => { let live = true; setFound(null); setPhoto(0); fetchItem(slug).then((r) => live && setFound(r)).catch(() => live && setFound("missing")); return () => { live = false; }; }, [slug]);
  useEffect(() => {
    if (!found) return;
    if (found === "missing") return setPageMeta({ title: "Item not found", description: "This item is not on the website.", path: "/bazaar", index: false });
    const x = found.item, summary = (x.description || `${x.title}, ${priceText(x)}, sold by ${x.business.name}, ${x.business.city}.`).replace(/\s+/g, " ").slice(0, 158), service = sectionOf(x.section)?.service;
    return setPageMeta({ title: x.title, description: summary, path: `/item/${x.slug}`, image: x.photos[0], index: !x.sold, data: { "@type": service ? "Service" : "Product", name: x.title, description: summary, category: sectionName(x.section), ...(x.photos.length ? { image: x.photos.map((p) => new URL(p, "https://anjumanearaian.org").href) } : {}), ...(service ? { provider: { "@type": x.business.slug ? "LocalBusiness" : "Person", name: x.business.name } } : {}), ...(x.price ? { offers: { "@type": "Offer", price: x.price, priceCurrency: "PKR", url: `https://anjumanearaian.org/item/${x.slug}`, availability: x.sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock", seller: { "@type": x.business.slug ? "Organization" : "Person", name: x.business.name } } } : {}) } });
  }, [found]);
  if (!found) return <p role="status" style={{ minHeight: 320, display: "grid", placeItems: "center" }}>Loading item...</p>;
  if (found === "missing") return <section className="shop-page" style={{ textAlign: "center", minHeight: 260 }}><h1>This item is not on the website</h1><p>It may have been removed, or the link is not complete.</p><Link to="/bazaar" className="shop-btn">Open the Araian Bazaar</Link></section>;
  const x = found.item, service = sectionOf(x.section)?.service, details = [...(x.condition ? [{ label: "Condition", value: x.condition === "new" ? "New" : "Used" }] : []), ...x.details];
  return <div className="shop-page">
    <nav aria-label="Breadcrumb"><Link to="/bazaar">Araian Bazaar</Link> › <Link to={`/bazaar?kind=${x.section}`}>{sectionName(x.section)}</Link></nav>
    <div className="shop-item">
      {x.photos.length > 0 && <div className="shop-item__photos"><a href={x.photos[photo]} target="_blank" rel="noreferrer" aria-label="Open the photo"><img src={x.photos[photo]} alt={`${x.title}, photo ${photo + 1}`} /></a>
        {x.photos.length > 1 && <div className="shop-item__thumbs">{x.photos.map((p, i) => <button type="button" key={p} aria-label={`Photo ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}><img src={p} alt="" loading="lazy" /></button>)}</div>}</div>}
      <div className="shop-item__info">
        <h1 dir="auto">{x.title}</h1>
        <p className="shop-item__price">{x.sold ? (service ? "Not available now" : "Sold") : priceText(x)}{!x.sold && x.price && x.priceNote ? <small dir="auto"> {x.priceNote}</small> : null}</p>
        {!x.sold && <AskSeller key={x.id} x={x} />}
        {details.length > 0 && <dl>{details.map((d) => <div key={d.label}><dt dir="auto">{d.label}</dt><dd dir="auto">{d.value}</dd></div>)}</dl>}
        {x.business.slug ? <Link to={`/business/${x.business.slug}`} className="shop-seller"><BusinessLogo name={x.business.name} logo={x.business.logoUrl} icon={x.business.iconUrl} size={60} max={100} label={false} /><span><strong dir="auto">{x.business.name}</strong><span><MapPin size={15} aria-hidden /> {x.business.city}</span><PackageMarks p={packages[x.business.packageKey]} small /></span></Link>
          : <div className="shop-seller"><span><strong dir="auto">{x.business.name}</strong><span><MapPin size={15} aria-hidden /> {x.business.city}</span>{x.business.member && <span className="shop-member"><BadgeCheck size={16} aria-hidden /> Anjuman member</span>}</span></div>}
      </div></div>
    {x.description && <section><h2>{service ? "About this service" : "Description"}</h2><p className="shop-item__text" dir="auto">{x.description}</p></section>}
    <p className="shop-safe">You deal directly with the seller. See the item and its papers before you pay. The Anjuman does not take the payment and does not guarantee the item.</p>
    {!x.sold && <ShareBox picture={{ title: x.title, label: priceText(x), date: x.business.name, place: x.business.city, image: x.photos[0], code: shortCode(x.id), action: service ? "Scan to see this service" : "Scan to see this item" }} photos={x.photos} />}
    {found.more.length > 0 && <section><h2>More to see</h2><ItemCards list={found.more} /></section>}
  </div>;
}
