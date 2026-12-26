// GOV-03/04/14: companies of the community as brands, what a listing brings them, and the packages. Products are in the bazaar.
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { ArrowRight, Globe, MapPin, MessageCircle, Phone, Search, Store } from "lucide-react";
import { isTopPackage, type PromoRate } from "../../../backend/lib/membershipFees";
import { BusinessLogo } from "../components/BusinessLogo";
import { OffersBlock } from "../components/Offers";
import { useParts } from "../lib/siteParts";
import { MemberPriceNote, openPackages, PackageCards, PackageMarks } from "../components/PackageCards";
import { LogoStrip } from "../components/SponsorLogos";
import { BusinessSocial, SocialIcons } from "../components/SocialIcons";
import { useBusinessCategories, fetchAllBusinesses, usePromoRates, useSponsorshipPackages, type Business } from "../lib/businessStore";
import { countPress } from "../lib/shopStore";
import { usePageText, useSocialLinks } from "../lib/siteContentStore";
import { smartSearchMatch } from "../lib/smartSearch";
import { whatsappLinkFor } from "../lib/whatsapp";
import "../../styles/shop.css";

const rs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
const webUrl = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);

function BusinessCard({ b }: { b: Business }) {
  const p = useSponsorshipPackages()[b.sponsorshipPackage], top = isTopPackage(p), chat = whatsappLinkFor(b.whatsapp), cover = b.additionalPhotos?.[0];
  return <article className={`biz-card${top ? " biz-card--top" : ""}`}>
    <Link to={`/business/${b.slug}`} tabIndex={-1} aria-hidden className={`biz-card__cover${cover ? "" : " biz-card__cover--plain"}`}>{cover && <img src={cover} alt="" loading="lazy" />}{p?.featured && <span>{p.name}</span>}</Link>
    <div className="biz-card__logo"><BusinessLogo name={b.businessName} logo={b.logoUrl} icon={b.iconUrl} size={76} max={132} border="3px solid white" /></div>
    <div className="biz-card__text"><h3 dir="auto"><Link to={`/business/${b.slug}`}>{b.businessName}</Link></h3>
      <p className="biz-card__muted">{b.category}<br /><MapPin size={15} aria-hidden /> {b.city}</p><PackageMarks p={p} small />
      {b.description && <p className="biz-card__about" dir="auto">{b.description}</p>}
      {b.discountOffer && <p className="biz-card__offer"><strong>Offer for Anjuman members</strong><span dir="auto">{b.discountOffer}</span></p>}</div>
    <div className="biz-card__foot"><a href={`tel:${b.phone}`} aria-label={`Call ${b.businessName}`} onClick={() => countPress(b.slug, "call")}><Phone size={18} aria-hidden />Call</a>{chat && <a href={chat} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${b.businessName}`} onClick={() => countPress(b.slug, "whatsapp")}><MessageCircle size={18} aria-hidden />WhatsApp</a>}{b.website && <a href={webUrl(b.website)} target="_blank" rel="noreferrer nofollow" aria-label={`Website of ${b.businessName}`} onClick={() => countPress(b.slug, "website")}><Globe size={18} aria-hidden /></a>}<BusinessSocial text={b.socialLinks} name={b.businessName} /></div>
  </article>;
}
/** Plain arithmetic with the owner's own number: how many new customers pay back the fee. No sales are promised. */
function FeeCalculator() {
  const list = openPackages(useSponsorshipPackages()), [key, setKey] = useState(""), [member, setMember] = useState(true), [box, setBox] = useState("1000");
  const p = list.find((x) => x.key === key) || list[0], profit = Number(box.replace(/[,\s]/g, "")) || 0;
  if (!p) return null;
  const fee = member ? p.memberAmount : p.amount, need = profit > 0 ? Math.ceil(fee / profit) : 0;
  return <section className="biz-calc" aria-labelledby="calc-title"><h3 id="calc-title" className="biz-h3">How many customers pay back the fee?</h3>
    <div className="biz-calc__form"><label>Your profit on one sale, in rupees<input inputMode="numeric" maxLength={12} value={box} onChange={(e) => setBox(e.target.value.replace(/[^\d,\s]/g, ""))} /></label>
      <label>Package<select value={p.key} onChange={(e) => setKey(e.target.value)}>{list.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
      <label>You are<select value={member ? "yes" : "no"} onChange={(e) => setMember(e.target.value === "yes")}><option value="yes">An Anjuman member</option><option value="no">Not a member</option></select></label></div>
    <p role="status" className="biz-calc__answer">{need ? <><strong>{need.toLocaleString("en-US")} new {need === 1 ? "customer" : "customers"}</strong> in the whole year {need === 1 ? "pays" : "pay"} back the fee of {rs(fee)}. Every customer after that is your gain.</> : "Write your profit on one sale."}</p>
    <p className="biz-calc__note">This is only arithmetic with your own number. The Anjuman brings your name in front of people and does not promise a number of sales.</p></section>;
}
function RateCard({ rates }: { rates: PromoRate[] }) {
  if (!rates.length) return null;
  return <div id="promotion" style={{ marginTop: 40, scrollMarginTop: 100 }}><h3 className="biz-h3">Single promotion prices</h3><p className="biz-lead">For a company that wants one post or one video without a yearly package. Money paid to Facebook or YouTube for advertising is separate.</p>
    <table className="biz-rates"><thead><tr><th scope="col">Work</th><th scope="col">Member</th><th scope="col">Non-member</th></tr></thead><tbody>{rates.map((r) => <tr key={r.key}><th scope="row">{r.name}</th><td>{rs(r.memberAmount)}</td><td>{rs(r.amount)}</td></tr>)}</tbody></table></div>;
}

export function BusinessPage() {
  const categoryList = useBusinessCategories(), { open } = useParts();
  const packages = useSponsorshipPackages(), rates = usePromoRates().filter((r) => r.active && r.amount > 0), t = usePageText("headings"), social = useSocialLinks(), [params, setParams] = useSearchParams(), { hash } = useLocation(), kind = params.get("kind") || "";
  const [q, setQ] = useState(""), [city, setCity] = useState(""), [businesses, setBusinesses] = useState<Business[] | null>(null), [failed, setFailed] = useState(false);
  const load = () => { setFailed(false); fetchAllBusinesses(1, 50, false).then((r) => setBusinesses(r.data || [])).catch(() => setFailed(true)); };
  useEffect(load, []);
  // "See the packages" from the bazaar opens this page at the packages, once the companies above have their height.
  useEffect(() => { if (hash === "#packages" && businesses) document.getElementById("packages")?.scrollIntoView(); }, [hash, businesses]);
  const list = businesses || [], sponsors = list.filter((b) => packages[b.sponsorshipPackage]?.homepage), words = q.trim(), cities = [...new Set(list.map((b) => b.city).filter(Boolean))].sort();
  const found = useMemo(() => list.filter((b) => (!city || b.city === city) && (!words || smartSearchMatch([b.businessName, b.ownerName, b.category, b.city, b.description, b.productsServices], words))), [businesses, city, words]);
  const by = new Map<string, number>(); found.forEach((b) => by.set(b.category, (by.get(b.category) || 0) + 1));
  const categories = [...categoryList.filter((c) => by.has(c)), ...[...by.keys()].filter((c) => !categoryList.includes(c))], shown = kind ? found.filter((b) => b.category === kind) : found;
  const steps = [[t.business_step1_title, t.business_step1_text], [t.business_step2_title, t.business_step2_text], [t.business_step3_title, t.business_step3_text], [t.business_step4_title, t.business_step4_text]];
  return <div className="biz">
    <header className="biz-hero"><div className="biz-wrap">
      <p className="biz-hero__crumb"><Link to="/">Home</Link> › Business Directory</p>
      <h1 dir="auto">{t.business_title}</h1><p dir="auto">{t.business_subtitle}</p>
      <form role="search" className="biz-search" onSubmit={(e) => { e.preventDefault(); document.getElementById("companies")?.scrollIntoView({ block: "start" }); }}>
        <label className="biz-search__box"><Search size={21} aria-hidden /><input type="search" value={q} aria-label="Search companies" placeholder="Search a company or what it does" onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
        <button type="submit">Search</button></form>
      <div className="biz-hero__links"><Link to="/business/submit" className="biz-gold">Register Business <ArrowRight size={17} aria-hidden /></Link><Link to="/business/my-shop">My business</Link>{open("bazaar") && <Link to="/bazaar"><Store size={18} aria-hidden />Araian Bazaar</Link>}</div>
    </div></header>
    {open("logos_business") && sponsors.length > 0 && <div className="biz-wrap" style={{ paddingTop: 14 }}><LogoStrip list={sponsors}>Supported by <strong>{sponsors.length} {sponsors.length === 1 ? "company" : "companies"}</strong> of our community</LogoStrip></div>}

    <div className="biz-wrap"><section id="companies" aria-labelledby="companies-title" style={{ marginTop: 26, scrollMarginTop: 100 }}><div className="biz-head"><h2 id="companies-title">{kind || "Companies"}</h2>{open("services") && <Link to="/services">Services by members</Link>}</div>
      {categories.length > 1 && <div className="biz-kinds" role="group" aria-label="Category" style={{ margin: "0 0 22px" }}>{categories.map((c) => <button type="button" key={c} className="biz-kind biz-kind--text" aria-pressed={kind === c} onClick={() => setParams(kind === c ? {} : { kind: c }, { preventScrollReset: true })}><span>{c}</span><small>{by.get(c)}</small></button>)}</div>}
      {failed ? <p className="biz-empty" role="alert">The directory could not be loaded. <button type="button" onClick={load}>Try again</button></p> : !businesses ? <p className="biz-empty" role="status">Loading companies...</p>
        : shown.length ? <div className="biz-grid">{shown.map((b) => <BusinessCard key={b.id} b={b} />)}</div> : <p className="biz-empty">No company matches your search. Try another word or city.</p>}</section>
      <OffersBlock limit={6} style={{ marginTop: 44 }} /></div>

    <section className="biz-value" aria-labelledby="value-title"><div className="biz-wrap"><h2 id="value-title" dir="auto">{t.business_value_heading}</h2><p dir="auto">{t.business_value_text}</p>
      <ol>{steps.map(([title, text]) => <li key={title}><h3 dir="auto">{title}</h3><p dir="auto">{text}</p></li>)}</ol><FeeCalculator /></div></section>

    <section id="packages" aria-labelledby="packages-title" className="biz-packages" style={{ marginTop: 0 }}><div className="biz-wrap">
      <h2 id="packages-title">Listing packages</h2>
      <h3 className="biz-h3" style={{ marginTop: 10 }} dir="auto">{t.business_heading}</h3><p className="biz-lead" dir="auto">{t.business_text}</p>
      <PackageCards /><MemberPriceNote />
      <p className="biz-lead" style={{ margin: "14px 0 0" }}>Stars show the listing package, not customer reviews.</p>
      <RateCard rates={rates} />
      {social.length > 0 && <div className="biz-channels"><h3 className="biz-h3">Our pages that carry your promotion</h3><SocialIcons size={24} style={{ display: "inline-grid", placeItems: "center", width: 48, height: 48, borderRadius: 10, background: "white", border: "1px solid #dfe6e1", color: "#1a4d2e" }} /></div>}
      <Link to="/business/submit" className="shop-btn" style={{ marginTop: 28 }}>Register your business <ArrowRight size={17} aria-hidden /></Link>
    </div></section>
  </div>;
}
