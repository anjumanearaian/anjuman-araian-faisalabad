// GOV-03/09: two references, name and mobile number only. A private record; the office does not have to check them.
// Kept in the form draft, so nothing typed here is lost when the page changes or reloads.
import { MatrimonialReference } from "../../lib/matrimonialStore";

export const blankReference = (): MatrimonialReference => ({ name: "", profession: "", phone: "", city: "", address: "" });
const digits = (v?: string) => String(v || "").replace(/\D/g, "");
export function referenceProblem(refs: MatrimonialReference[]): string {
  const seen = new Set<string>();
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i], missing = [!r.name?.trim() && "name", (digits(r.phone).length < 10 || digits(r.phone).length > 15) && "mobile number"].filter(Boolean);
    if (missing.length) return `Reference ${i + 1}: please add ${missing.join(", ")}.`;
    const last = digits(r.phone).slice(-10);
    if (seen.has(last)) return `Reference ${i + 1}: use a different mobile number for each reference.`;
    seen.add(last);
  }
  return refs.length < 2 ? "Please add two references." : "";
}

export function ReferencesFields({ email, refs, error, onChange }: { email: string; refs: MatrimonialReference[]; error?: string; onChange: (refs: MatrimonialReference[]) => void }) {
  const update = (i: number, k: keyof MatrimonialReference, v: string) => onChange(refs.map((r, n) => n === i ? { ...r, [k]: v } : r));
  return <section id="reference-step" data-error={error ? "true" : undefined} style={{ marginTop: 18, border: `1px solid ${error ? "#dc2626" : "#b9cfc1"}`, borderRadius: 12, background: "#fbfdfb", padding: 16 }}>
    <h3 style={{ margin: 0, color: GREEN, fontSize: 19 }}>Two references * · دو حوالہ جات</h3>
    <p lang="ur" dir="rtl" style={ur}>دو ایسے افراد لکھیں جو امیدوار یا خاندان کو جانتے ہوں۔ نام اور موبائل نمبر کافی ہے۔ انجمن ان کی جانچ نہیں کرتی۔ دونوں خاندان راضی ہوں تو یہ نام اور نمبر دوسری فیملی کو دیے جائیں گے تاکہ وہ خود تسلی کر لے۔ پہلے ان دونوں افراد کو بتا دیں۔</p>
    <p style={text}>The Anjuman does not check references. When both families agree, the other family gets these names and numbers, to check for itself. Please tell these two people first.</p>
    {email && <p style={{ ...text, background: "#eef6f0", borderRadius: 8, padding: "10px 12px", overflowWrap: "anywhere" }}>You are signed in as <strong>{email}</strong>. You do not need to enter your email again.</p>}
    {error && <p role="alert" style={{ ...text, color: "#a31515", fontWeight: 700 }}>{error}</p>}
    {refs.map((r, i) => <fieldset key={i} style={{ border: "1px solid #d3dfd7", borderRadius: 10, padding: 13, margin: "12px 0 0", minWidth: 0 }}>
      <legend style={{ color: GREEN, fontWeight: 800, fontSize: 16, padding: "0 6px" }}>Reference {i + 1}</legend>
      <div className="grid2" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
        <F label="Full name * · نام"><input style={input} value={r.name || ""} onChange={e => update(i, "name", e.target.value)}/></F>
        <F label="Mobile number * · موبائل نمبر"><input inputMode="tel" style={input} value={r.phone || ""} onChange={e => update(i, "phone", e.target.value)}/></F>
        <F label="Work (optional) · پیشہ"><input style={input} value={r.profession || ""} onChange={e => update(i, "profession", e.target.value)}/></F>
        <F label="City (optional) · شہر"><input style={input} value={r.city || ""} onChange={e => update(i, "city", e.target.value)}/></F>
        <F label="Address (optional) · پتہ"><input style={input} value={r.address || ""} onChange={e => update(i, "address", e.target.value)}/></F>
      </div>
      {refs.length > 2 && <button type="button" style={{ ...btn, color: "#a31515", marginTop: 10 }} onClick={() => onChange(refs.filter((_, n) => n !== i))}>Remove reference {i + 1}</button>}
    </fieldset>)}
    {refs.length < 8 && <button type="button" style={{ ...btn, marginTop: 12 }} onClick={() => onChange([...refs, blankReference()])}>+ Add another reference</button>}
  </section>;
}
function F({ label, children }: { label: string; children: React.ReactNode }) { return <label style={{ display: "block", fontSize: 16, color: GREEN, fontWeight: 700, minWidth: 0 }}>{label}<div style={{ marginTop: 5 }}>{children}</div></label>; }
const GREEN = "#1a4d2e";
const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.6, color: "#2f3d35", margin: "10px 0 0" };
const ur: React.CSSProperties = { fontSize: 18, lineHeight: 1.9, color: "#2f3d35", margin: "6px 0 0" };
const input: React.CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", fontSize: 17, minHeight: 48, background: "white", color: "#1f2b24", fontWeight: 400 };
const btn: React.CSSProperties = { border: "1px solid #8fa698", background: "white", color: GREEN, borderRadius: 8, padding: "10px 14px", minHeight: 44, fontSize: 16, fontWeight: 700, cursor: "pointer" };
