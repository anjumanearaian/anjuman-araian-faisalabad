// GOV-03/14: the Araian Bazaar. Products are kept apart from the companies page, which is only for company branding.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Plus, Search } from "lucide-react";
import { sectionName, SHOP_SECTIONS, type PublicItem } from "../../../backend/lib/shopTypes";
import type { BazaarTerms } from "../../../backend/lib/membershipFees";
import { BazaarRates } from "../components/shop/SellerDesk";
import { ItemCards, SECTION_ICONS } from "../components/shop/ShopItems";
import { fetchShopFront } from "../lib/shopStore";
import { useParts } from "../lib/siteParts";
import { usePageText } from "../lib/siteContentStore";
import { smartSearchMatch } from "../lib/smartSearch";
import "../../styles/shop.css";

export function BazaarPage() {
  const { open } = useParts(), t = usePageText("headings"), [params, setParams] = useSearchParams(), kind = params.get("kind") || "";
  const [items, setItems] = useState<PublicItem[] | null>(null), [terms, setTerms] = useState<BazaarTerms | null>(null), [failed, setFailed] = useState(false), [q, setQ] = useState(""), [city, setCity] = useState(""), [sort, setSort] = useState("new");
  const load = () => { setFailed(false); fetchShopFront().then((r) => { setItems(r.items); setTerms(r.bazaar); }).catch(() => setFailed(true)); };
  useEffect(load, []);
  const all = items || [], words = q.trim(), cities = [...new Set(all.map((i) => i.business.city))].sort();
  const found = useMemo(() => all.filter((i) => (!city || i.business.city === city) && (!words || smartSearchMatch([i.title, sectionName(i.section), i.business.name, i.business.city], words))), [items, city, words]);
  const by = new Map<string, number>(); found.forEach((i) => by.set(i.section, (by.get(i.section) || 0) + 1));
  const price = (x: PublicItem) => x.price ?? (sort === "low" ? Infinity : -1), picked = kind ? found.filter((i) => i.section === kind) : found;
  const shown = sort === "new" ? picked : [...picked].sort((a, b) => (sort === "low" ? price(a) - price(b) : price(b) - price(a)));
  return <div className="biz">
    <header className="bazaar-hero"><div className="biz-wrap">
      <div className="bazaar-hero__top"><div><h1 dir="auto">{t.bazaar_title}</h1><p dir="auto">{t.bazaar_subtitle}</p></div><Link to="/bazaar/sell" className="shop-btn"><Plus size={20} aria-hidden />Sell something</Link></div>
      {all.length > 0 && <form role="search" className="biz-search" onSubmit={(e) => { e.preventDefault(); document.getElementById("items")?.scrollIntoView({ block: "start" }); }}>
        <label className="biz-search__box"><Search size={21} aria-hidden /><input type="search" value={q} aria-label="Search the bazaar" placeholder="Car, suit, tile, lawyer" onChange={(e) => setQ(e.target.value)} /></label>
        <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select><button type="submit">Search</button></form>}
    </div></header>
    <div className="biz-wrap" id="items" style={{ scrollMarginTop: 100 }}>
      {by.size > 0 && <div className="biz-kinds" role="group" aria-label="Category" style={{ marginTop: 26 }}>{SHOP_SECTIONS.filter((s) => by.has(s.key)).map((s) => { const Icon = SECTION_ICONS[s.key]; return <button type="button" key={s.key} className="biz-kind" aria-pressed={kind === s.key} onClick={() => setParams(kind === s.key ? {} : { kind: s.key }, { preventScrollReset: true })}><Icon size={24} aria-hidden /><span>{s.name}</span><small>{by.get(s.key)}</small></button>; })}</div>}
      <section aria-labelledby="for-sale"><div className="biz-head"><h2 id="for-sale">{kind ? sectionName(kind) : "All products and services"}</h2>{shown.length > 1 && <label>Sort by<select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="low">Lowest price</option><option value="high">Highest price</option></select></label>}</div>
        {failed ? <p className="biz-empty" role="alert">The bazaar could not be loaded. <button type="button" onClick={load}>Try again</button></p> : !items ? <p className="biz-empty" role="status">Loading the bazaar...</p> : shown.length ? <ItemCards list={shown} /> : <p className="biz-empty">{all.length ? "Nothing matches your search." : "The first products will appear here soon."}</p>}</section>
    </div>
    <section className="biz-packages" aria-labelledby="sell-here"><div className="biz-wrap"><h2 id="sell-here" dir="auto">{t.bazaar_heading}</h2><p className="biz-lead" dir="auto">{t.bazaar_text}</p>
      {terms && <BazaarRates terms={terms} />}
      <div className="biz-actions"><Link to="/bazaar/sell" className="shop-btn">Add my products</Link><Link to="/member/register" className="shop-btn shop-btn--plain">Become a member</Link>{open("business") && <Link to="/business#packages" className="shop-btn shop-btn--plain">Company packages</Link>}</div>
      <p className="biz-lead" style={{ margin: "22px 0 0" }}>You deal directly with the seller. The Anjuman does not take the payment and does not guarantee the item.</p></div></section>
  </div>;
}
