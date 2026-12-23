// GOV-06/09: small public profiles, like the member directory, without name, photo or contact.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { SearchPicker } from "../components/ui/SearchPicker";
import { smartSearchMatch } from "../lib/smartSearch";
import type { BasicCard } from "../lib/rishtaShare";
const GREEN = "#1a4d2e";
export function RishtaListPage() {
  const [cards, setCards] = useState<BasicCard[]>([]), [state, setState] = useState<"loading" | "ok" | "failed">("loading"), [retry, setRetry] = useState(0);
  const [gender, setGender] = useState(""), [city, setCity] = useState(""), [age, setAge] = useState(""), [query, setQuery] = useState("");
  useEffect(() => {
    let live = true; setState("loading");
    fetch("/api/__proxy__matrimonial__cards", { cache: "no-store", credentials: "omit" }).then(r => r.ok ? r.json() : Promise.reject()).then(j => { if (live) { setCards(j.cards || []); setState("ok"); } }).catch(() => live && setState("failed"));
    return () => { live = false; };
  }, [retry]);
  const cities = useMemo(() => cards.map(c => c.city || "").filter(Boolean), [cards]);
  const shown = useMemo(() => { const [min, max] = age.split("-").map(Number); return cards.filter(c => (!gender || c.gender === gender) && (!city || c.city === city) && (!age || (Number(c.age) >= min && Number(c.age) <= max)) && (!query.trim() || smartSearchMatch([c.profileCode, c.city, c.country, c.education, c.profession, c.maritalStatus], query))); }, [cards, gender, city, age, query]);
  return <div><PageHeader title="Rishta Profiles" subtitle="رشتوں کی مختصر پروفائلیں" breadcrumb={["Home", "Matrimonial", "Profiles"]}/>
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "26px 16px 60px" }}>
      <p style={text}>Names, photos and phone numbers are not shown here. Both families get them only after both sides agree. The Anjuman only connects families. Please check the other family yourself.</p>
      <p lang="ur" dir="rtl" style={{ ...text, fontSize: 18, lineHeight: 1.9 }}>یہاں نام، تصویر اور فون نمبر نہیں دکھائے جاتے۔ یہ صرف دونوں خاندانوں کی رضامندی کے بعد دیے جاتے ہیں۔ انجمن صرف رابطہ کرواتی ہے، چھان بین خاندان خود کریں۔</p>
      {state === "ok" && cards.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, margin: "16px 0" }}>
        <label style={lab}>Looking for · تلاش<select style={field} value={gender} onChange={e => setGender(e.target.value)}><option value="">Boys and girls</option><option value="female">Girls · لڑکیاں</option><option value="male">Boys · لڑکے</option></select></label>
        <label style={lab}>Age · عمر<select style={field} value={age} onChange={e => setAge(e.target.value)}><option value="">Any age</option>{["18-24", "25-29", "30-34", "35-44", "45-110"].map(a => <option key={a} value={a}>{a === "45-110" ? "45 and above" : a.replace("-", " to ")}</option>)}</select></label>
        <div><span style={lab}>City · شہر{city && <button type="button" onClick={() => setCity("")} style={{ marginInlineStart: 8, border: 0, background: "none", color: GREEN, textDecoration: "underline", fontSize: 15, cursor: "pointer" }}>Clear</button>}</span><div style={{ marginTop: 5 }}><SearchPicker label="City" value={city} options={cities} onChange={setCity} fixed/></div></div>
        <label style={lab}>Education or work · تعلیم یا کام<input style={field} value={query} onChange={e => setQuery(e.target.value)} placeholder="Doctor, MBA…"/></label>
      </div>}
      {state === "loading" && <p role="status" style={text}>Loading profiles…</p>}
      {state === "failed" && <div role="alert" style={text}>Profiles could not be loaded. <button type="button" style={btn} onClick={() => setRetry(n => n + 1)}>Try again</button></div>}
      {state === "ok" && !cards.length && <div style={{ ...card, textAlign: "center" }}><h2 style={{ color: GREEN, fontSize: 21, marginTop: 0 }}>No profiles to show yet · ابھی کوئی پروفائل نہیں</h2><p style={text}>A profile appears here after the office approves it, if the family allowed it.</p><Link to="/matrimonial" style={btn}>Go to Matrimonial · رشتہ سروس</Link></div>}
      {state === "ok" && cards.length > 0 && <p role="status" style={{ ...text, fontWeight: 700 }}>{shown.length} {shown.length === 1 ? "profile" : "profiles"}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))", gap: 14 }}>{shown.map(c => <article key={c.profileCode} style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><strong style={{ color: GREEN, fontSize: 20 }}>{c.gender === "female" ? "Girl" : "Boy"}{c.age ? `, ${c.age}` : ""} · {c.gender === "female" ? "لڑکی" : "لڑکا"}</strong><span style={{ fontSize: 15, color: "#3d4c44" }}>{c.profileCode}</span></div>
        <dl style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: "6px 12px", fontSize: 16, lineHeight: 1.5, margin: "12px 0" }}>{([["Education", c.education], ["Work", c.profession], ["City", [c.city, c.country].filter(Boolean).join(", ")], ["Status", c.maritalStatus], ["Height", c.heightCm && `${Math.floor(Math.round(c.heightCm / 2.54) / 12)} ft ${Math.round(c.heightCm / 2.54) % 12} in`], ["Prefers age", c.preferredAge]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt style={{ color: "#3d4c44" }}>{k}</dt><dd style={{ margin: 0, fontWeight: 700, color: "#1f2b24", overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl>
        <Link to={"/rishta/" + c.profileCode} style={btn}>View profile · تفصیل</Link>
      </article>)}</div>
    </section></div>;
}
const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.65, color: "#2f3d35", margin: "6px 0" };
const lab: React.CSSProperties = { display: "block", fontSize: 16, fontWeight: 700, color: GREEN };
const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 5, border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", minHeight: 48, fontSize: 16, background: "white", color: "#1f2b24", fontWeight: 400 };
const card: React.CSSProperties = { background: "white", border: "1px solid #cfdcd3", borderRadius: 13, padding: 18 };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", background: GREEN, color: "white", border: 0, borderRadius: 9, padding: "11px 16px", minHeight: 46, boxSizing: "border-box", fontSize: 16, fontWeight: 800, textDecoration: "none", cursor: "pointer" };
