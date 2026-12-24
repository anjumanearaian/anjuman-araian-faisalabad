// GOV-03/04: the promotion rate card. Saved together with the packages, by the same approval.
import { Plus } from "lucide-react";
import { SUGGESTED_RATES, type PromoRate } from "../../../../../backend/lib/membershipFees";

export type RateRow = PromoRate & { fresh?: string };
export const rateProblem = (rows: RateRow[]) => {
  for (const r of rows) {
    const name = r.name.trim() || "New promotion price";
    if (r.name.trim().length < 3) return "Write the name of every promotion price.";
    if (Boolean(r.amount) !== Boolean(r.memberAmount)) return `${name}: write both prices, or leave both empty.`;
    if (r.memberAmount > r.amount) return `${name}: the member price cannot be higher than the non-member price.`;
  }
  return "";
};
export function PromoRates({ rows, canEdit, onChange }: { rows: RateRow[]; canEdit: boolean; onChange: (rows: RateRow[]) => void }) {
  const set = (i: number, part: Partial<RateRow>) => onChange(rows.map((r, n) => (n === i ? { ...r, ...part } : r)));
  const money = (i: number, key: "amount" | "memberAmount", label: string) => <label className="fin-field" style={{ flex: "1 1 120px" }}>{label}<input type="number" min={0} step={1} inputMode="numeric" readOnly={!canEdit} aria-label={`${rows[i].name || "New price"}, ${label}`} value={rows[i][key] || ""} onChange={(e) => set(i, { [key]: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>;
  return <div className="fin-stack">
    <div className="fin-between"><div><h3 id="promotion-prices" style={{ scrollMarginTop: 90 }}>Promotion prices</h3><p className="fin-muted">The price of one post, video or interview. A price without an amount stays off the website. A new kind can be used in the packages after you save it.</p></div>
      {canEdit && <span className="fin-row"><button type="button" className="fin-btn" onClick={() => { if (confirm("Fill the standard kinds with the suggested prices? You can change them before you save.")) onChange(rows.map((r) => (SUGGESTED_RATES[r.key] ? { ...r, memberAmount: SUGGESTED_RATES[r.key][0], amount: SUGGESTED_RATES[r.key][1] } : r))); }}>Use suggested prices</button><button type="button" className="fin-btn" onClick={() => onChange([...rows, { key: "", name: "", amount: 0, memberAmount: 0, active: true, fresh: `r${Date.now()}` }])}><Plus size={17} aria-hidden />Add kind</button></span>}</div>
    {rows.map((r, i) => <div key={r.key || r.fresh} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "end", borderTop: "1px solid #D9DFD9", paddingTop: 12, opacity: r.active ? 1 : 0.7 }}>
      <label className="fin-field" style={{ flex: "3 1 240px" }}>Kind of work<input type="text" maxLength={80} readOnly={!canEdit} value={r.name} onChange={(e) => set(i, { name: e.target.value })} /></label>{money(i, "memberAmount", "Member (Rs.)")}{money(i, "amount", "Non-member (Rs.)")}
      {canEdit && (r.key ? <button type="button" className="fin-btn" onClick={() => set(i, { active: !r.active })}>{r.active ? "Close" : "Open"}</button> : <button type="button" className="fin-btn" onClick={() => onChange(rows.filter((_, n) => n !== i))}>Remove</button>)}</div>)}
  </div>;
}
