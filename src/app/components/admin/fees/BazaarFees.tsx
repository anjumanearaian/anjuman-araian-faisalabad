// GOV-03/04: the Araian Bazaar rate list. Saved with the other fees, by the same approval.
import { bazaarText, type BazaarTerms } from "../../../../../backend/lib/membershipFees";

export function BazaarFees({ terms, canEdit, onChange }: { terms: BazaarTerms; canEdit: boolean; onChange: (t: BazaarTerms) => void }) {
  const box = (key: keyof BazaarTerms, label: string) => <label className="fin-field">{label}<input type="number" min={0} step={1} inputMode="numeric" readOnly={!canEdit} value={Number.isFinite(terms[key]) ? terms[key] : ""} onChange={(e) => onChange({ ...terms, [key]: e.target.value === "" ? NaN : Math.round(Number(e.target.value)) })} /></label>;
  const t = bazaarText(terms);
  return <div className="fin-stack">
    <div><h3 id="bazaar-fees" style={{ scrollMarginTop: 90 }}>Araian Bazaar rate list</h3><p className="fin-muted">For people who sell without a company package. When the time is over, the products leave the website by themselves. Company packages have their own number of products under Business packages.</p></div>
    <h4>Anjuman member</h4><div className="fin-filters">{box("memberAmount", "Member fee (Rs.), 0 means free")}{box("memberItems", "Products at one time, free listing")}{box("memberDays", "Days each free product stays")}</div>
    <h4>Not a member</h4><div className="fin-filters">{box("amount", "Non-member fee (Rs.)")}{box("months", "Months of a paid listing")}{box("items", "Products at one time, paid listing")}</div>
    <div style={{ background: "#F7F8F5", borderRadius: 10, padding: 14 }}><strong>The website shows</strong><p>Member: {t.member}</p><p>Non-member: {t.other}</p></div>
  </div>;
}
