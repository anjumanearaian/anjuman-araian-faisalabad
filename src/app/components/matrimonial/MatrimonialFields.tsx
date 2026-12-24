// GOV-02/03/09: the same questions, lists and rules on the candidate form and the office form.
import { useState } from "react";
import { SearchPicker } from "../ui/SearchPicker";
import { HeightFeetInches, OtherChoice } from "../ui/OtherChoice";
import { EDUCATION_OPTIONS, EMPLOYMENT_TYPE_OPTIONS, FAMILY_SETUP_OPTIONS, INCOME_BANDS, MARITAL_STATUS_OPTIONS, PROFESSION_OPTIONS, SECT_OPTIONS } from "../../lib/matrimonialOptions";
import { MATRIMONIAL_ALL_PAKISTAN_CITIES, MATRIMONIAL_COUNTRY_OPTIONS, MATRIMONIAL_LANGUAGE_OPTIONS } from "../../lib/matrimonialStructuredOptions";
import { CURRENCY_OPTIONS, ExtraFields, PrefLayer, faisalabadFirst, mergedChoices, oneChoiceList, wasMarried, workKind } from "../../lib/matrimonialWork";

const GREEN = "#1a4d2e";
const real = (list: readonly string[]) => list.filter(x => x !== "Other");
const PAKISTAN_CITIES = faisalabadFirst(MATRIMONIAL_ALL_PAKISTAN_CITIES);
const ABROAD = real(MATRIMONIAL_COUNTRY_OPTIONS).filter(c => c !== "Pakistan");
type Set = (key: any, value: any) => void;

export function CareerFields({ form, set, errors = {} }: { form: ExtraFields & { education: string; profession: string; employmentType: string; incomeBand: string; currency: string; country: string }; set: Set; errors?: Record<string, string | undefined> }) {
  const kind = workKind(form.employmentType), income = form.incomeBand && form.incomeBand !== "Prefer not to say";
  return <>
    <Row k="education" label="Education * · تعلیم" error={errors.education}><SearchPicker keepOrder label="Education" title="Education · تعلیم" value={form.education} options={real(EDUCATION_OPTIONS)} invalid={!!errors.education} onChange={v => set("education", v.slice(0, 150))}/></Row>
    <Row label="Degree or subject (optional) · ڈگری یا مضمون"><input style={input} maxLength={120} placeholder="For example: BS Computer Science" value={form.degree} onChange={e => set("degree", e.target.value)}/></Row>
    <Row k="profession" label="Profession * · پیشہ" error={errors.profession}><SearchPicker keepOrder label="Profession" title="Profession · پیشہ" value={form.profession} options={real(PROFESSION_OPTIONS)} invalid={!!errors.profession} onChange={v => set("profession", v.slice(0, 150))}/></Row>
    <Row k="employmentType" label="Type of work · کام کی قسم" error={errors.employmentType}><OtherChoice label="employmentType" value={form.employmentType} options={EMPLOYMENT_TYPE_OPTIONS} onChange={v => set("employmentType", v)} maxLength={120}/></Row>
    {kind === "business" && <>
      <Row label="Business name · کاروبار کا نام"><input style={input} maxLength={120} value={form.businessName} onChange={e => set("businessName", e.target.value)}/></Row>
      <Row label="What does the business do? · کاروبار کیا ہے؟"><input style={input} maxLength={120} placeholder="For example: cloth shop" value={form.businessNature} onChange={e => set("businessNature", e.target.value)}/></Row>
      <Row label="Position · عہدہ"><input style={input} maxLength={120} placeholder="For example: owner, partner" value={form.designation} onChange={e => set("designation", e.target.value)}/></Row>
    </>}
    {kind === "job" && <>
      <Row label="Job title · عہدہ"><input style={input} maxLength={120} placeholder="For example: manager, teacher" value={form.designation} onChange={e => set("designation", e.target.value)}/></Row>
      <Row label="Company or department (optional) · ادارہ"><input style={input} maxLength={120} value={form.businessName} onChange={e => set("businessName", e.target.value)}/></Row>
    </>}
    <Row label="Monthly income (optional) · ماہانہ آمدن"><div style={{ display: "flex", gap: 8 }}>
      <select aria-label="Monthly income" style={input} value={form.incomeBand} onChange={e => set("incomeBand", e.target.value)}>{INCOME_BANDS.map(x => <option key={x}>{x}</option>)}</select>
      {income && <select aria-label="Currency" style={{ ...input, width: 104, flexShrink: 0 }} value={form.currency} onChange={e => set("currency", e.target.value)}>{CURRENCY_OPTIONS.map(x => <option key={x}>{x}</option>)}</select>}</div></Row>
  </>;
}

export function HomeDistrictField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Row label="Home district (optional) · آبائی ضلع"><SearchPicker keepOrder label="Home district" title="Home district · آبائی ضلع" value={value} options={PAKISTAN_CITIES} onChange={v => onChange(v.slice(0, 100))}/></Row>;
}
export function LanguagesField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Row label="Languages · زبانیں"><SearchPicker multi keepOrder label="Languages" title="Languages · زبانیں" placeholder="Choose one or more · زبانیں چنیں" value={value} options={real(MATRIMONIAL_LANGUAGE_OPTIONS)} onChange={onChange}/></Row>;
}
export function ChildrenField({ maritalStatus, value, onChange }: { maritalStatus: string; value: string; onChange: (v: string) => void }) {
  if (!wasMarried(maritalStatus)) return null;
  return <Row label="Children · بچے"><select aria-label="Children" style={input} value={value} onChange={e => onChange(e.target.value)}>{["", "None", "1", "2", "3", "4 or more", "Prefer not to say"].map(x => <option key={x} value={x}>{x || "Select"}</option>)}</select></Row>;
}

type PartnerForm = ExtraFields & { gender: string; ageMin: string; ageMax: string; heightMin: string; heightMax: string; incomeMinimum: string; partnerNotes: string; educationPref: PrefLayer; professionPref: PrefLayer; countryPref: PrefLayer; cityPref: PrefLayer; maritalPref: PrefLayer; familyPref: PrefLayer; sectPref: PrefLayer };
export function PartnerFields({ form, set, errors = {} }: { form: PartnerForm; set: Set; errors?: Record<string, string | undefined> }) {
  const countries = mergedChoices(form.countryPref), [abroadOpen, setAbroadOpen] = useState(false);
  const place = countries === "Pakistan" ? "pakistan" : countries || abroadOpen ? "abroad" : "any";
  const pick = (key: keyof PartnerForm, label: string, urdu: string, options: readonly string[], fixed = false) => <Row label={`${label} · ${urdu}`}><SearchPicker multi keepOrder fixed={fixed} label={`Preferred ${label.toLowerCase()}`} title={`${label} · ${urdu}`} placeholder={mergedChoices(form[key] as PrefLayer) ? "Add another · مزید چنیں" : "No preference · کوئی شرط نہیں"} value={mergedChoices(form[key] as PrefLayer)} options={options} onChange={v => set(key, oneChoiceList(form[key] as PrefLayer, v))}/></Row>;
  const age = (key: "ageMin" | "ageMax", label: string) => <select aria-label={label} style={input} value={form[key]} onChange={e => set(key, e.target.value)}><option value="">{label}</option>{Array.from({ length: 63 }, (_, i) => String(i + 18)).map(n => <option key={n}>{n}</option>)}</select>;
  return <>
    <p style={hint}>Leave a box empty if it does not matter. You can choose more than one answer.</p>
    <div className="grid2 admin-mat-grid" style={grid}>
      <Row k="ageMax" label="Age · عمر" error={errors.ageMax}><div style={pair}>{age("ageMin", "From")}{age("ageMax", "To")}</div></Row>
      <Row k="heightMax" label="Height · قد (ft / in)" error={errors.heightMax}><div style={pair}><HeightFeetInches label="Shortest height" placeholder="From" value={form.heightMin} onChange={v => set("heightMin", v)}/><HeightFeetInches label="Tallest height" placeholder="To" value={form.heightMax} onChange={v => set("heightMax", v)}/></div></Row>
      {pick("educationPref", "Education", "تعلیم", real(EDUCATION_OPTIONS))}
      <Row label={form.gender === "male" ? "Working or at home? · ملازمت یا گھر؟" : "Partner's work · کام"}><select aria-label="Partner's work" style={input} value={form.partnerWork} onChange={e => set("partnerWork", e.target.value)}><option value="">No preference · کوئی شرط نہیں</option><option value="working">{form.gender === "male" ? "Working woman · ملازمت پیشہ" : "Working · کام کرتے ہوں"}</option>{(form.gender === "male" || form.partnerWork === "home") && <option value="home">{form.gender === "male" ? "Housewife · گھریلو خاتون" : "At home · گھر پر"}</option>}</select></Row>
      {form.partnerWork !== "home" && pick("professionPref", "Profession", "پیشہ", real(PROFESSION_OPTIONS))}
      <Row label="Country · ملک"><select aria-label="Preferred country" style={input} value={place} onChange={e => { const v = e.target.value; setAbroadOpen(v === "abroad"); set("countryPref", oneChoiceList(form.countryPref, v === "pakistan" ? "Pakistan" : "")); }}><option value="pakistan">Pakistan · پاکستان</option><option value="abroad">Other countries too · بیرونِ ملک بھی</option><option value="any">Any country · کوئی بھی ملک</option></select></Row>
      {place === "abroad" && pick("countryPref", "Which countries", "کون سے ملک", ["Pakistan", ...ABROAD])}
      {pick("cityPref", "City", "شہر", PAKISTAN_CITIES)}
      {pick("maritalPref", "Marital status", "ازدواجی حیثیت", MARITAL_STATUS_OPTIONS, true)}
    </div>
    <details style={more}><summary style={summary}>More choices (optional) · مزید</summary><div className="grid2 admin-mat-grid" style={{ ...grid, paddingBottom: 14 }}>
      {pick("familyPref", "Family setup", "خاندان", FAMILY_SETUP_OPTIONS, true)}
      {pick("sectPref", "Sect", "مسلک", SECT_OPTIONS.filter(x => !/other|prefer/i.test(x)))}
      <Row label="Lowest monthly income · کم از کم آمدن"><input aria-label="Lowest monthly income" inputMode="numeric" style={input} value={form.incomeMinimum} onChange={e => set("incomeMinimum", e.target.value.replace(/\D/g, "").slice(0, 9))}/></Row>
    </div></details>
    <Row label="Anything else? · کوئی اور بات"><textarea rows={3} maxLength={600} style={{ ...input, resize: "vertical" }} value={form.partnerNotes} onChange={e => set("partnerNotes", e.target.value)}/></Row>
  </>;
}

function Row({ label, error, k, children }: { label: string; error?: string; k?: string; children: React.ReactNode }) {
  return <div data-field={k} data-error={error ? "true" : undefined} style={{ minWidth: 0 }}><div style={lab}>{label}</div>{children}{error && <div style={{ color: "#b91c1c", fontSize: 16, marginTop: 4 }}>{error}</div>}</div>;
}
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", background: "white", color: "#26352d", fontSize: 16, minHeight: 48 };
const lab: React.CSSProperties = { color: GREEN, fontSize: 16, fontWeight: 800, marginBottom: 7, lineHeight: 1.4 };
const hint: React.CSSProperties = { fontSize: 16, lineHeight: 1.6, color: "#3d4c44", margin: "0 0 12px" };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 16 };
const pair: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 };
const more: React.CSSProperties = { border: "1px solid #d8e1da", borderRadius: 10, padding: "0 13px", margin: "14px 0" };
const summary: React.CSSProperties = { padding: "13px 0", cursor: "pointer", color: GREEN, fontWeight: 800, fontSize: 16 };
