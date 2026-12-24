// GOV-03/04/14: the public business community: search, things for sale, businesses, services, offers and the rate card on one page.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowRight, Globe, MapPin, MessageCircle, Phone, Search, Store } from "lucide-react";
import { isTopPackage, type PromoRate } from "../../../backend/lib/membershipFees";
import { sectionName, SHOP_SECTIONS, type PublicItem } from "../../../backend/lib/shopTypes";
import { BusinessLogo } from "../components/BusinessLogo";
import { OffersBlock } from "../components/Offers";
import { MemberPriceNote, PackageCards, PackageMarks } from "../components/PackageCards";
import { ItemCards, SECTION_ICONS } from "../components/shop/ShopItems";
import { LogoStrip } from "../components/SponsorLogos";
import { BusinessSocial, SocialIcons } from "../components/SocialIcons";
import { businessCategories, fetchAllBusinesses, useSponsorshipPackages, type Business } from "../lib/businessStore";
import { fetchPublicServices, whatsappLink, type PublicService } from "../lib/serviceListingStore";
import { fetchShopFront } from "../lib/shopStore";
import { usePageText, useSocialLinks } from "../lib/siteContentStore";
import { smartSearchMatch } from "../lib/smartSearch";
import { whatsappLinkFor } from "../lib/whatsapp";
import "../../styles/shop.css";

const rs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
const webUrl = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);
type Show = "all" | "businesses" | "shop" | "services";

function BusinessCard({ b, items }: { b: Business; items: number }) {
  const p = useSponsorshipPackages()[b.sponsorshipPackage], top = isTopPackage(p), chat = whatsappLinkFor(b.whatsapp), cover = b.additionalPhotos?.[0];
  return <article className={`biz-card${top ? " biz-card--top" : ""}`}>
    <Link to={`/business/${b.slug}`} tabIndex={-1} aria-hidden className={`biz-card__cover${cover ? "" : " biz-card__cover--plain"}`}>{cover && <img src={cover} alt="" loading="lazy" />}{p?.featured && <span>{p.name}</span>}</Link>
    <div className="biz-card__logo"><BusinessLogo name={b.businessName} logo={b.logoUrl} icon={b.iconUrl} size={76} max={132} border="3px solid white" /></div>
    <div className="biz-card__text"><h3 dir="auto"><Link to={`/business/${b.slug}`}>{b.businessName}</Link></h3>
      <p className="biz-card__muted">{b.category}<br /><MapPin size={15} aria-hidden /> {b.city}</p><PackageMarks p={p} small />
      {b.description && <p className="biz-card__about" dir="auto">{b.description}</p>}
      {b.discountOffer && <p className="biz-card__offer"><strong>Offer for Anjuman members</strong><span dir="auto">{b.discountOffer}</span></p>}</div>
    <div className="biz-card__foot"><a href={`tel:${b.phone}`} aria-label={`Call ${b.businessName}`}><Phone size={18} aria-hidden />Call</a>{chat && <a href={chat} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${b.businessName}`}><MessageCircle size={18} aria-hidden />WhatsApp</a>}{b.website && <a href={webUrl(b.website)} target="_blank" rel="noreferrer nofollow" aria-label={`Website of ${b.businessName}`}><Globe size={18} aria-hidden /></a>}<BusinessSocial text={b.socialLinks} name={b.businessName} />{items > 0 && <Link to={`/business/${b.slug}`} className="biz-card__shop"><Store size={18} aria-hidden />{items} for sale</Link>}</div>
  </article>;
}
function RateCard({ rates }: { rates: PromoRate[] }) {
  if (!rates.length) return null;
  return <div style={{ marginTop: 36 }}><h3 className="biz-h3">Single promotion prices</h3><p className="biz-lead">For a business that wants one post or one video without a yearly package. Money paid to Facebook or YouTube for advertising is separate.</p>
    <table className="biz-rates"><thead><tr><th scope="col">Work</th><th scope="col">Member</th><th scope="col">Non-member</th></tr></thead><tbody>{rates.map((r) => <tr key={r.key}><th scope="row">{r.name}</th><td>{rs(r.memberAmount)}</td><td>{rs(r.amount)}</td></tr>)}</tbody></table></div>;
}

export function BusinessPage() {
  const packages = useSponsorshipPackages(), t = usePageText("headings"), social = useSocialLinks(), [params, setParams] = useSearchParams();
  const [q, setQ] = useState(""), [city, setCity] = useState(""), [sort, setSort] = useState("new");
  const [businesses, setBusinesses] = useState<Business[] | null>(null), [failed, setFailed] = useState(false), [front, setFront] = useState<{ items: PublicItem[]; rates: PromoRate[] }>({ items: [], rates: [] }), [services, setServices] = useState<PublicService[]>([]);
  const load = () => { setFailed(false); fetchAllBusinesses(1, 50, false).then((r) => setBusinesses(r.data || [])).catch(() => setFailed(true)); };
  useEffect(() => { load(); fetchShopFront().then(setFront).catch(() => {}); fetchPublicServices().then(setServices).catch(() => {}); }, []);
  const show = (["businesses", "shop", "services"].includes(params.get("show") || "") ? params.get("show") : "all") as Show, kind = params.get("kind") || "";
  const go = (next: Show, k = "") => setParams({ ...(next === "all" ? {} : { show: next }), ...(k ? { kind: k } : {}) }, { preventScrollReset: true });

  const list = businesses || [], sponsors = list.filter((b) => packages[b.sponsorshipPackage]?.homepage), words = q.trim(), hit = (fields: unknown[]) => !words || smartSearchMatch(fields as string[], words);
  const shops = useMemo(() => list.filter((b) => (!city || b.city === city) && hit([b.businessName, b.ownerName, b.category, b.city, b.description, b.productsServices, ...front.items.filter((i) => i.business.slug === b.slug).map((i) => i.title)])), [list, city, words, front]);
  const goods = useMemo(() => front.items.filter((i) => (!city || i.business.city === city) && hit([i.title, sectionName(i.section), i.business.name, i.business.city])), [front, city, words]);
  const helps = useMemo(() => services.filter((s) => (!city || s.city === city) && hit([s.title, s.category, s.city, s.area, s.description, s.memberName])), [services, city, words]);
  const cities = [...new Set([...list.map((b) => b.city), ...services.map((s) => s.city)].filter(Boolean))].sort();
  const shownShops = show === "businesses" && kind ? shops.filter((b) => b.category === kind) : shops;
  const picked = show === "shop" && kind ? goods.filter((i) => i.section === kind) : goods, price = (x: PublicItem) => x.price ?? (sort === "low" ? Infinity : -1);
  const shownGoods = sort === "new" ? picked : [...picked].sort((a, b) => (sort === "low" ? price(a) - price(b) : price(b) - price(a)));
  const count = <T,>(rows: T[], key: (x: T) => string) => { const m = new Map<string, number>(); rows.forEach((x) => m.set(key(x), (m.get(key(x)) || 0) + 1)); return m; };
  const goodsBy = count(goods, (i) => i.section), shopsBy = count(shops, (b) => b.category);
  const tabs: Array<[Show, string, number | null]> = [["all", "Everything", null], ["businesses", "Businesses", shops.length], ["shop", "For sale", goods.length], ["services", "Services by members", helps.length]];
  const categories = [...businessCategories.filter((c) => shopsBy.has(c)), ...[...shopsBy.keys()].filter((c) => !businessCategories.includes(c))];
  const tile = (key: string, label: string, n: number, Icon: typeof Store, to: Show, value: string) => <button type="button" key={key} className="biz-kind" aria-pressed={show === to && kind === value} onClick={() => go(to, show === to && kind === value ? "" : value)}><Icon size={24} aria-hidden /><span>{label}</span><small>{n}</small></button>;
  const has = (part: Show) => show === "all" || show === part, nothing = businesses && !(has("businesses") && shownShops.length) && !(has("shop") && shownGoods.length) && !(has("services") && helps.length);

  return <div className="biz">
    <header className="biz-hero"><div className="biz-wrap">
      <p className="biz-hero__crumb"><Link to="/">Home</Link> › Business Directory</p>
      <h1>{t.business_title}</h1><p dir="auto">{t.business_subtitle}</p>
      <form role="search" className="biz-search" onSubmit={(e) => { e.preventDefault(); document.getElementById("results")?.scrollIntoView({ block: "start" }); }}>
        <label className="biz-search__box"><Search size={21} aria-hidden /><input type="search" value={q} aria-label="Search businesses, things for sale and services" placeholder="Search a business, a product or a service" onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
        <button type="submit">Search</button></form>
      <div className="biz-hero__links"><Link to="/business/submit" className="biz-gold">Register Business <ArrowRight size={17} aria-hidden /></Link><Link to="/business/my-shop"><Store size={18} aria-hidden />My shop</Link><a href="#packages">Packages and prices</a></div>
    </div></header>

    {sponsors.length > 0 && <div className="biz-wrap" style={{ paddingTop: 14 }}><LogoStrip list={sponsors}>Supported by <strong>{sponsors.length} {sponsors.length === 1 ? "business" : "businesses"}</strong> of our community</LogoStrip></div>}
    <div className="biz-wrap" id="results" style={{ scrollMarginTop: 100 }}>
      <div className="biz-tabs" role="group" aria-label="What to show">{tabs.map(([key, label, n]) => <button type="button" key={key} aria-pressed={show === key} onClick={() => go(key)}>{label}{n !== null && <span>{n}</span>}</button>)}</div>
      {((show === "all" || show === "shop") && goodsBy.size > 0 || (show === "businesses" && categories.length > 0)) && <div className="biz-kinds" role="group" aria-label="Category">{show !== "businesses" ? SHOP_SECTIONS.filter((s) => goodsBy.has(s.key)).map((s) => tile(s.key, s.name, goodsBy.get(s.key)!, SECTION_ICONS[s.key], "shop", s.key)) : categories.map((c) => tile(c, c, shopsBy.get(c)!, Store, "businesses", c))}</div>}

      {has("shop") && (shownGoods.length > 0 || show === "shop") && <section aria-labelledby="for-sale"><div className="biz-head"><h2 id="for-sale">{kind && show === "shop" ? sectionName(kind) : "For sale"}</h2>{show === "shop" ? shownGoods.length > 1 && <label>Sort by<select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="low">Lowest price</option><option value="high">Highest price</option></select></label> : shownGoods.length > 8 && <button type="button" onClick={() => go("shop")}>See all {shownGoods.length}</button>}</div>
        {shownGoods.length ? <ItemCards list={show === "shop" ? shownGoods : shownGoods.slice(0, 8)} /> : <p className="biz-empty">{front.items.length ? "Nothing matches your search." : "Nothing is for sale yet. Businesses with an online shop add their products here."}</p>}</section>}

      {show === "all" && !words && <OffersBlock limit={6} style={{ marginTop: 44 }} />}

      {has("businesses") && <section aria-labelledby="businesses"><div className="biz-head"><h2 id="businesses">{kind && show === "businesses" ? kind : "Businesses"}</h2></div>
        {failed ? <p className="biz-empty" role="alert">The directory could not be loaded. <button type="button" onClick={load}>Try again</button></p> : !businesses ? <p className="biz-empty" role="status">Loading businesses...</p>
          : shownShops.length ? <div className="biz-grid">{shownShops.map((b) => <BusinessCard key={b.id} b={b} items={front.items.filter((i) => i.business.slug === b.slug).length} />)}</div> : !nothing || show === "businesses" ? <p className="biz-empty">No business matches your search.</p> : null}</section>}

      {has("services") && (helps.length > 0 || show === "services") && <section aria-labelledby="services"><div className="biz-head"><h2 id="services">Services by members</h2><Link to="/services">Open the Services Directory</Link></div>
        {helps.length ? <ul className="biz-services">{(show === "services" ? helps : helps.slice(0, 6)).map((s) => { const wa = whatsappLink(s.whatsapp); return <li key={s.id}><h3 dir="auto">{s.title}</h3><p>{s.memberName}<br />{s.category}, {s.city}</p><div><a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}><Phone size={17} aria-hidden />Call</a>{wa && <a href={wa} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden />WhatsApp</a>}</div></li>; })}</ul> : <p className="biz-empty">{services.length ? "No service matches your search." : "No services are listed yet. Doctors, lawyers, teachers and technicians who are members can list theirs."}</p>}</section>}
      {show === "all" && nothing && !failed && <p className="biz-empty">Nothing matches your search. Try another word or city.</p>}
    </div>

    <section id="packages" aria-labelledby="packages-title" className="biz-packages"><div className="biz-wrap">
      <h2 id="packages-title">Listing packages</h2>
      <h3 className="biz-h3" style={{ marginTop: 10 }} dir="auto">{t.business_heading}</h3><p className="biz-lead" dir="auto">{t.business_text}</p>
      <PackageCards /><MemberPriceNote />
      <p className="biz-lead" style={{ marginTop: 14 }}>Stars show the listing package, not customer reviews.</p>
      <RateCard rates={front.rates} />
      {social.length > 0 && <div className="biz-channels"><h3 className="biz-h3">Our pages that carry your promotion</h3><SocialIcons size={24} style={{ display: "inline-grid", placeItems: "center", width: 48, height: 48, borderRadius: 10, background: "white", border: "1px solid #dfe6e1", color: "#1a4d2e" }} /></div>}
      <Link to="/business/submit" className="shop-btn" style={{ marginTop: 28 }}>Register your business <ArrowRight size={17} aria-hidden /></Link>
    </div></section>
  </div>;
}
