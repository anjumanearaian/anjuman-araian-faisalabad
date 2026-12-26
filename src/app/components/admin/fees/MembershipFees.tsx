// GOV-03/04/14: membership categories and fees. Edits stay on this page until they are sent for approval.
import { DollarRatePanel } from "./DollarRatePanel";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { bazaarProblem, feeText, type BazaarTerms, isBaseType, type FeeCurrency, type FeeFrequency } from "../../../../../backend/lib/membershipFees";
import { Notice } from "../finance/shared";
import { BusinessPackages, shopProblem, type ShopRow } from "./BusinessPackages";
import { BazaarFees } from "./BazaarFees";
import { PromoRates, rateProblem, type RateRow } from "./PromoRates";
import { membershipRows, ProposalCard, rs, SubmitBox, type Act, type FeesView, type MembershipFee } from "./shared";

type Draft = MembershipFee & { fresh?: boolean };
const blank = (): Draft => ({ id: `new-${Date.now()}`, type: "", name: "", description: "", amount: null, currency: "PKR", frequency: "year", months: null, eligibility: "", onForm: true, active: true, incomeHead: "", fee: "", fresh: true });

function CategoryForm({ row, onSave, onCancel }: { row: Draft; onSave: (row: Draft) => void; onCancel: () => void }) {
  const [form, setForm] = useState(row), [amount, setAmount] = useState(row.amount ? String(row.amount) : ""), [months, setMonths] = useState(row.months ? String(row.months) : "6"), [problem, setProblem] = useState("");
  const set = (patch: Partial<Draft>) => { setForm((old) => ({ ...old, ...patch })); setProblem(""); };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: "center" }); }, []);
  const fixed = !form.fresh, base = isBaseType(form.type);
  const save = () => {
    const value = amount.trim() ? Number(amount) : null, period = form.frequency === "months" ? Number(months) : null;
    if (form.name.trim().length < 3) return setProblem("Write the category name.");
    if (value === null ? form.active && !(fixed && row.amount === null) : !(value > 0) || (form.currency === "PKR" && !Number.isInteger(value))) return setProblem("Write the fee as a whole number above 0.");
    if (period !== null && !(Number.isInteger(period) && period >= 1 && period <= 120)) return setProblem("Months must be between 1 and 120.");
    const next = { ...form, name: form.name.trim(), amount: value, months: period };
    onSave({ ...next, fee: feeText(next) });
  };
  return <div ref={box} className="fin-card fin-stack" style={{ background: "#F7F8F5" }}>
    <h3>{form.fresh ? "New category" : `Edit ${row.name}`}</h3>
    <div className="fin-filters">
      <label className="fin-field">Name<input type="text" maxLength={60} value={form.name} readOnly={fixed && !base} onChange={(e) => set({ name: e.target.value })} placeholder="For example: Patron-in-Chief" /></label>
      <label className="fin-field">Currency<select value={form.currency} disabled={fixed} onChange={(e) => set({ currency: e.target.value as FeeCurrency })}><option value="PKR">Rupees (Rs.)</option><option value="USD">US dollars, for overseas</option></select></label>
      <label className="fin-field">Fee<input type="number" min={1} step={form.currency === "PKR" ? 1 : 0.01} inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setProblem(""); }} /></label>
      <label className="fin-field">Paid<select value={form.frequency} disabled={fixed && base} onChange={(e) => set({ frequency: e.target.value as FeeFrequency })}><option value="year">Every year</option><option value="once">Once, for life</option><option value="months">Every few months</option></select></label>
      {form.frequency === "months" && <label className="fin-field">Number of months<input type="number" min={1} max={120} value={months} onChange={(e) => setMonths(e.target.value)} /></label>}
    </div>
    <label className="fin-field">Benefits<input type="text" maxLength={300} value={form.description} onChange={(e) => set({ description: e.target.value })} /></label>
    <label className="fin-field">Who can join (optional)<input type="text" maxLength={300} value={form.eligibility} onChange={(e) => set({ eligibility: e.target.value })} /></label>
    <label className="fin-row"><input type="checkbox" checked={form.onForm} onChange={(e) => set({ onForm: e.target.checked })} /><span>People can choose this on the public membership form. If not ticked, only the office can give it.</span></label>
    {fixed && !base && <p className="fin-muted">The name is printed on receipts, so it stays the same.</p>}
    {problem && <Notice kind="error">{problem}</Notice>}
    <div className="fin-row"><button type="button" className="fin-btn fin-main" onClick={save}>{form.fresh ? "Add to list" : "Keep changes"}</button><button type="button" className="fin-btn" onClick={onCancel}>Cancel</button></div>
  </div>;
}

export function MembershipFees({ view, busy, act, canEdit, part }: { view: FeesView; busy: boolean; act: Act; canEdit: boolean; /** Which tab is open. The draft is one, so a change on one tab stays while another is open. */ part: "membership" | "business" | "promotion" | "bazaar" }) {
  const { tiers, executiveFee, business, rates, bazaar, version, pending } = view.membership;
  const [draft, setDraft] = useState<Draft[] | null>(null), [exec, setExec] = useState(""), [open, setOpen] = useState(""), [shops, setShops] = useState<ShopRow[] | null>(null), [work, setWork] = useState<RateRow[] | null>(null), [market, setMarket] = useState<BazaarTerms | null>(null);
  const shopRows: ShopRow[] = shops || business, rateRows: RateRow[] = work || rates, marketRow = market || bazaar;
  const rows: Draft[] = draft || tiers, execValue = exec === "" ? executiveFee : Number(exec);
  const changes = useMemo(() => membershipRows(tiers, rows.map((r) => (r.type ? r : { ...r, type: r.id })), executiveFee, execValue, business, shopRows.map((b) => ({ ...b, key: b.key || b.fresh! })), rates, rateRows.map((r) => ({ ...r, key: r.key || r.fresh! })), bazaar, marketRow), [tiers, rows, executiveFee, execValue, business, shopRows, rates, rateRows, bazaar, marketRow]);
  const reset = () => { setDraft(null); setExec(""); setOpen(""); setShops(null); setWork(null); setMarket(null); };
  const put = (row: Draft) => { setDraft(rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row]); setOpen(""); };
  async function submit(reason: string, assignedTo: string | null, applyNow: boolean) {
    const list = rows.map((r) => ({ type: r.type, name: r.name, description: r.description, eligibility: r.eligibility, amount: r.amount, currency: r.currency, frequency: r.frequency, months: r.months, onForm: r.onForm, active: r.active }));
    if (await act({ action: "membership_fees_propose", tiers: list, executiveFee: execValue, business: shopRows.map((b) => ({ key: b.key, name: b.name, amount: b.amount, memberAmount: b.memberAmount, benefits: b.benefits, featured: b.featured, homepage: b.homepage, social: b.social, approvedMark: b.approvedMark, coupons: b.coupons, stars: b.stars, directory: b.directory, items: b.items, promo: b.promo, active: b.active })), rates: rateRows.map((r) => ({ key: r.key, name: r.name, amount: r.amount, memberAmount: r.memberAmount, active: r.active })), bazaar: marketRow, reason, baseVersion: version, assignedTo, applyNow }, "Sent for approval.")) reset();
  }
  const blocked = Number.isInteger(execValue) && execValue > 0 ? shopProblem(shopRows) || rateProblem(rateRows) || bazaarProblem(marketRow) : "Write the Executive Member contribution as a whole number above 0.";
  return <div className="fin-stack">
    {pending && <ProposalCard title="Membership and business fee proposal" view={view} proposal={pending} prefix="membership_fees" busy={busy} act={act} rows={membershipRows(tiers, pending.tiers, executiveFee, pending.executiveFee, business, pending.business, rates, pending.rates, bazaar, pending.bazaar)}
      onEdit={canEdit ? () => { setDraft(pending.tiers.map((t) => (tiers.some((x) => x.type === t.type) ? t : { ...t, type: "", fresh: true }))); setExec(String(pending.executiveFee)); setShops(pending.business.map((b) => (business.some((x) => x.key === b.key) ? b : { ...b, key: "", fresh: b.key }))); setWork(pending.rates.map((r) => (rates.some((x) => x.key === r.key) ? r : { ...r, key: "", fresh: r.key }))); setMarket(pending.bazaar); setOpen(""); } : undefined} />}
    <section className="fin-card fin-stack">
      {part === "membership" && <>
      <div className="fin-between"><h3>Membership categories</h3>{canEdit && <button type="button" className="fin-btn" onClick={() => setOpen("new")}><Plus size={17} aria-hidden />Add category</button>}</div>
      {open === "new" && <CategoryForm row={blank()} onSave={put} onCancel={() => setOpen("")} />}
      <div className="fin-scroll fin-cards"><table className="fin-table" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Category</th><th role="columnheader" scope="col">Fee</th><th role="columnheader" scope="col">Applications</th>{canEdit && <th role="columnheader" scope="col">Change</th>}</tr></thead>
        <tbody role="rowgroup">{rows.map((r) => <tr role="row" key={r.id}>
          <td role="cell" data-label="Category"><span><strong>{r.name}</strong>{r.description && <small>{r.description}</small>}{r.eligibility && <small>Who can join: {r.eligibility}</small>}</span></td>
          <td role="cell" data-label="Fee"><strong>{r.fee}</strong></td>
          <td role="cell" data-label="Applications">{!r.active ? "Archived" : !r.amount ? "Closed until a fee is set" : r.onForm ? "Open" : "Office only"}</td>
          {canEdit && <td role="cell" data-label="Change"><span className="fin-row"><button type="button" className="fin-btn" aria-label={`Edit ${r.name}`} onClick={() => setOpen(r.id)}>Edit</button>
            {r.fresh ? <button type="button" className="fin-btn" onClick={() => setDraft(rows.filter((x) => x.id !== r.id))}>Remove</button> : <button type="button" className="fin-btn" aria-label={`${r.active ? "Archive" : "Restore"} ${r.name}`} onClick={() => put({ ...r, active: !r.active })}>{r.active ? "Archive" : "Restore"}</button>}</span></td>}
        </tr>)}</tbody></table></div>
      {rows.some((r) => r.currency === "USD" && r.active) && <DollarRatePanel canEdit={canEdit} />}
      {open && open !== "new" && rows.some((r) => r.id === open) && <CategoryForm key={open} row={rows.find((r) => r.id === open)!} onSave={put} onCancel={() => setOpen("")} />}
      <div className="fin-between" style={{ background: "#F7F8F5", borderRadius: 10, padding: 14 }}>
        <div style={{ flex: "1 1 280px" }}><strong>Executive Member contribution</strong><p className="fin-muted">Paid every year from January to December, in addition to the member's own Annual or Lifetime fee.</p></div>
        {canEdit ? <label className="fin-field">Rupees per year<input type="number" min={1} step={1} style={{ maxWidth: 170 }} value={exec === "" ? String(executiveFee) : exec} onChange={(e) => setExec(e.target.value)} /></label> : <strong>{rs(executiveFee)} / year</strong>}
      </div>
      </>}
      {part === "business" && <BusinessPackages rows={shopRows} rates={rateRows.filter((r) => r.key)} canEdit={canEdit} onChange={setShops} />}
      {part === "promotion" && <PromoRates rows={rateRows} canEdit={canEdit} onChange={setWork} />}
      {part === "bazaar" && <BazaarFees terms={marketRow} canEdit={canEdit} onChange={setMarket} />}
      {canEdit && changes.length > 0 && <SubmitBox view={view} busy={busy} blocked={blocked || undefined} onSubmit={(r, a, now) => void submit(r, a, now)} note={pending ? "This replaces the proposal that is waiting now." : undefined}>
        <div><strong>Your changes</strong><ul style={{ margin: "6px 0 0", paddingLeft: 20, listStyle: "disc" }}>{changes.map(([k, a, b]) => <li key={k}>{k}: {a} → <strong>{b}</strong></li>)}</ul></div>
        <div><button type="button" className="fin-btn" onClick={reset}>Undo all changes</button></div>
      </SubmitBox>}
    </section>
  </div>;
}
