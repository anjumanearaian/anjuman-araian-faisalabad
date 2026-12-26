// GOV-03/04: business listing packages with a member price and a non-member price. Edits stay here until they are saved.
import { Plus } from "lucide-react";
import { benefitLines, isBasePackage, MAX_ITEMS, packageFeatures, promoLines, promoWorth, SUGGESTED_PACKAGES, type BusinessFee, type PromoRate } from "../../../../../backend/lib/membershipFees";
import { rs } from "./shared";

export type ShopRow = BusinessFee & { fresh?: string };
const fresh = (part: Partial<ShopRow> = {}): ShopRow => ({ key: "", name: "", amount: 0, memberAmount: 0, benefits: "", featured: false, homepage: false, social: false, approvedMark: false, coupons: false, stars: 0, directory: true, items: 0, promo: {}, active: true, price: "", memberPrice: "", incomeHead: "", fresh: `n${Date.now()}${Math.random()}`, ...part });
export const shopProblem = (rows: ShopRow[]) => {
  for (const r of rows) {
    const name = r.name.trim() || "New package";
    if (r.name.trim().length < 3) return "Write the name of every business package.";
    if (![r.amount, r.memberAmount].every((n) => Number.isInteger(n) && n >= 0)) return `${name}: write both prices as whole numbers. 0 means free.`;
    if (r.memberAmount > r.amount) return `${name}: the member price cannot be higher than the non-member price.`;
  }
  return "";
};
export function BusinessPackages({ rows, rates, canEdit, onChange }: { rows: ShopRow[]; rates: PromoRate[]; canEdit: boolean; onChange: (rows: ShopRow[]) => void }) {
  const set = (i: number, part: Partial<ShopRow>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...part } : r)));
  const suggest = () => {
    if (!confirm("Fill the three standard packages with the suggested names, prices and benefits? You can change them before you save.")) return;
    onChange(rows.map((r) => { const s = SUGGESTED_PACKAGES.find((x) => x.key === r.key); return s ? { ...r, ...s } : r; }));
  };
  const money = (i: number, key: "amount" | "memberAmount", label: string) => <label className="fin-field">{label}<input type="number" min={0} step={1} inputMode="numeric" value={Number.isNaN(rows[i][key]) ? "" : rows[i][key]} onChange={(e) => set(i, { [key]: e.target.value === "" ? NaN : Number(e.target.value) })} />{rows[i][key] === 0 && <span style={{ color: "#166534", fontWeight: 700 }}>Free · مفت</span>}</label>;
  const tick = (i: number, key: "directory" | "featured" | "approvedMark" | "social" | "coupons" | "homepage", label: string) => <label className="fin-row"><input type="checkbox" checked={Boolean(rows[i][key])} onChange={(e) => set(i, { [key]: e.target.checked })} /><span>{label}</span></label>;
  return <div className="fin-stack">
    <div className="fin-between"><div><h3 id="business-packages" style={{ scrollMarginTop: 90 }}>Business listing packages</h3><p className="fin-muted">Prices are for one year. Write 0 to make a package free. A business whose owner is an approved member pays the member price.</p></div>
      {canEdit && <span className="fin-row"><button type="button" className="fin-btn" onClick={suggest}>Use suggested packages</button><button type="button" className="fin-btn" onClick={() => onChange([...rows, fresh()])}><Plus size={17} aria-hidden />Add package</button></span>}</div>
    <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,290px),1fr))" }}>
      {rows.map((r, i) => <div key={r.key || r.fresh} className="fin-stack" style={{ border: "1px solid #D9DFD9", borderRadius: 10, padding: 14, background: r.active ? "#fff" : "#F3F3F1", alignContent: "start" }}>
        {canEdit ? <>
          <label className="fin-field">Package name<input type="text" maxLength={60} readOnly={Boolean(r.key) && !isBasePackage(r.key)} value={r.name} onChange={(e) => set(i, { name: e.target.value })} /></label>
          <div style={{ display: "grid", gap: 10, alignItems: "start", gridTemplateColumns: "1fr 1fr" }}>{money(i, "memberAmount", "Member (Rs.)")}{money(i, "amount", "Non-member (Rs.)")}</div>
          {r.amount > r.memberAmount && <p className="fin-muted">A member saves {rs(r.amount - r.memberAmount)} every year.</p>}
          <fieldset className="fin-stack" style={{ border: 0, margin: 0, padding: 0, gap: 8 }}><legend style={{ fontWeight: 700, padding: 0, marginBottom: 6 }}>The website does this by itself</legend>
            {tick(i, "directory", "Company in the business directory")}{tick(i, "featured", "Shown above Basic listings")}{tick(i, "approvedMark", "Approved Business mark")}{tick(i, "social", "Social media links on the listing")}{tick(i, "coupons", "Discount coupons with a scan code")}{tick(i, "homepage", "Logo with our sponsors")}
            <label className="fin-field">Stars and card design<select value={r.stars} onChange={(e) => set(i, { stars: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n ? `${n} star${n > 1 ? "s" : ""}` : "No stars"}{n === 5 ? ", luxury gold card" : n ? ", premium card" : ", simple card"}</option>)}</select></label>
            <label className="fin-field">Araian Bazaar: products at one time<input type="number" min={0} max={MAX_ITEMS} step={1} inputMode="numeric" value={r.items || ""} placeholder="0, not in the bazaar" onChange={(e) => set(i, { items: Math.min(MAX_ITEMS, Math.max(0, Math.round(Number(e.target.value) || 0))) })} /></label></fieldset>
          <fieldset className="fin-stack" style={{ border: 0, margin: 0, padding: 0, gap: 8 }}><legend style={{ fontWeight: 700, padding: 0, marginBottom: 6 }}>The office does this, times in one year</legend>
            {rates.filter((x) => x.active || r.promo[x.key]).map((x) => <label key={x.key} className="fin-between" style={{ flexWrap: "nowrap", gap: 10 }}><span>{x.name}</span><input type="number" min={0} max={365} step={1} inputMode="numeric" style={{ width: 84, flex: "none", minHeight: 44, border: "1px solid #7E8F85", borderRadius: 8, padding: "0 10px", font: "inherit", boxSizing: "border-box" }} value={r.promo[x.key] || ""} placeholder="0" onChange={(e) => { const promo = { ...r.promo, [x.key]: Math.min(365, Math.max(0, Math.round(Number(e.target.value) || 0))) }; if (!promo[x.key]) delete promo[x.key]; set(i, { promo }); }} /></label>)}
            {promoWorth(r, rates) > 0 && <p className="fin-muted">This work costs {rs(promoWorth(r, rates))} at the non-member prices in Promotion prices.</p>}</fieldset>
          <label className="fin-field">Extra benefits the office gives, one on each line<textarea rows={4} maxLength={1500} value={r.benefits} onChange={(e) => set(i, { benefits: e.target.value })} style={{ font: "inherit", fontWeight: 400, border: "1px solid #7E8F85", borderRadius: 8, padding: "10px 12px", width: "100%", boxSizing: "border-box", resize: "vertical" }} /></label>
          <div className="fin-row">{r.key ? <button type="button" className="fin-btn" onClick={() => set(i, { active: !r.active })}>{r.active ? "Close package" : "Open package"}</button> : <button type="button" className="fin-btn" onClick={() => onChange(rows.filter((_, n) => n !== i))}>Remove</button>}{!r.active && <span className="fin-muted">New businesses cannot choose it.</span>}</div>
        </> : <><strong>{r.name}{r.active ? "" : " (closed)"}</strong><p>Member {r.memberPrice}<br />Non-member {r.price}</p><ul style={{ margin: 0, paddingLeft: 20, listStyle: "disc" }}>{[...packageFeatures(r).filter((x) => x.on).map((x) => x.text), ...promoLines(r, rates), ...benefitLines(r.benefits)].map((x) => <li key={x}>{x}</li>)}</ul></>}
      </div>)}
    </div>
  </div>;
}
