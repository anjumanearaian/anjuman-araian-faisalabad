// GOV-06/09: small public profiles, like the member directory, without name, photo or contact.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { usePageText } from "../../lib/siteContentStore";
import { Bookmark, Heart } from "lucide-react";
import { CandidateAvatar } from "./CandidateAvatar";
import { SearchPicker } from "../ui/SearchPicker";
import { smartSearchMatch } from "../../lib/smartSearch";
import { apiClient } from "../../lib/apiClient";
import type { BasicCard } from "../../lib/rishtaShare";
import { heightText, PHOTO_NOTE } from "../../lib/rishtaShare";
const GREEN = "#1a4d2e";
const SAVED_KEY = "araian_saved_rishtas";
/** The list is a part of the one Matrimonial page. */
export function RishtaList({ own = [] }: { own?: string[] }) {
  const t = usePageText("headings");
  const [all, setCards] = useState<BasicCard[]>([]), [state, setState] = useState<"loading" | "ok" | "failed">("loading"), [retry, setRetry] = useState(0);
  const [gender, setGender] = useState(""), [city, setCity] = useState(""), [country, setCountry] = useState(""), [age, setAge] = useState(""), [query, setQuery] = useState("");
  // Saved in the signed-in account, or on this phone before sign-in. The other family sees only how many families saved it, never who.
  const [saved, setSaved] = useState<string[]>(() => { try { const v = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]"); return Array.isArray(v) ? v.filter(x => typeof x === "string") : []; } catch { return []; } });
  const [wide] = useState(() => window.matchMedia("(min-width:761px)").matches);
  const [onlySaved, setOnlySaved] = useState(false);
  const [saveNote, setSaveNote] = useState(""), signedIn = Boolean(localStorage.getItem("araian_member_token"));
  const keep = (next: string[]) => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ } return next; };
  const putSaved = (codes: string[]) => apiClient("/matrimonial/saved", { method: "PUT", body: JSON.stringify({ codes }) }).then(() => setSaveNote("")).catch(() => setSaveNote("Saved on this phone only. Your account could not be reached. · ابھی صرف اسی فون پر محفوظ ہے۔"));
  // Signed in: the list belongs to the account. Codes saved on this phone before signing in are added once.
  useEffect(() => {
    if (!signedIn) return; let live = true;
    apiClient<{ codes: string[] }>("/matrimonial/saved").then(r => { if (!live) return; const local = saved.filter(c => !r.codes.includes(c) && localStorage.getItem(SAVED_KEY + "_synced") !== "1"), next = [...r.codes, ...local].slice(-200); setSaved(keep(next)); if (local.length) void putSaved(next); try { localStorage.setItem(SAVED_KEY + "_synced", "1"); } catch { /* storage unavailable */ } }).catch(() => undefined);
    return () => { live = false; };
  }, [signedIn]);
  const toggleSaved = (code: string) => { const next = keep(saved.includes(code) ? saved.filter(c => c !== code) : [...saved, code].slice(-200)); setSaved(next); if (signedIn) void putSaved(next); };
  useEffect(() => {
    let live = true; setState("loading");
    fetch("/api/__proxy__matrimonial__cards", { cache: "no-store", credentials: "omit" }).then(r => r.ok ? r.json() : Promise.reject()).then(j => { if (live) { setCards(j.cards || []); setState("ok"); } }).catch(() => live && setState("failed"));
    return () => { live = false; };
  }, [retry]);
  // The family's own files are already at the top of the page.
  const ownKey = own.join(), cards = useMemo(() => all.filter(c => !ownKey.split(",").includes(c.profileCode)), [all, ownKey]);
  const countries = useMemo(() => [...new Set(cards.map(c => c.country || "").filter(Boolean))].sort(), [cards]), cities = useMemo(() => cards.filter(c => !country || c.country === country).map(c => c.city || "").filter(Boolean), [cards, country]);
  const shown = useMemo(() => { const [min, max] = age.split("-").map(Number); return cards.filter(c => (!onlySaved || saved.includes(c.profileCode)) && (!gender || c.gender === gender) && (!country || c.country === country) && (!city || c.city === city) && (!age || (Number(c.age) >= min && Number(c.age) <= max)) && (!query.trim() || smartSearchMatch([c.profileCode, c.city, c.country, c.education, c.profession, c.maritalStatus], query))); }, [cards, gender, country, city, age, query, onlySaved, saved]);
  return <section id="profiles" aria-label="Profiles" style={{ scrollMarginTop: 90, marginTop: 30 }}>
      <h2 style={{ color: GREEN, fontSize: 25, fontWeight: 800, margin: "0 0 4px" }}>{t.rishtas_title}</h2>
      {t.rishtas_subtitle && <p dir="auto" style={{ ...text, fontSize: 18 }}>{t.rishtas_subtitle}</p>}
      <p style={text}>Basic facts only. Please check the other family yourself. · صرف بنیادی معلومات۔ چھان بین خود کریں۔</p>
      {state === "ok" && cards.length > 0 && <details open={wide} style={{ background: "white", border: "1px solid #cfdcd3", borderRadius: 12, padding: "4px 16px", margin: "16px 0" }}><summary style={{ cursor: "pointer", color: GREEN, fontWeight: 700, fontSize: 17, minHeight: 48, display: "flex", alignItems: "center" }}>Filter · تلاش محدود کریں{[gender, country, city, age, query.trim()].filter(Boolean).length ? ` (${[gender, country, city, age, query.trim()].filter(Boolean).length})` : ""}</summary><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, margin: "4px 0 14px" }}>
        <label style={lab}>Looking for · تلاش<select style={field} value={gender} onChange={e => setGender(e.target.value)}><option value="">Boys and girls</option><option value="female">Girls · لڑکیاں</option><option value="male">Boys · لڑکے</option></select></label>
        <label style={lab}>Age · عمر<select style={field} value={age} onChange={e => setAge(e.target.value)}><option value="">Any age</option>{["18-24", "25-29", "30-34", "35-44", "45-110"].map(a => <option key={a} value={a}>{a === "45-110" ? "45 and above" : a.replace("-", " to ")}</option>)}</select></label>
        {countries.length > 1 && <label style={lab}>Country · ملک<select style={field} value={country} onChange={e => { setCountry(e.target.value); setCity(""); }}><option value="">All countries</option>{countries.map(c => <option key={c}>{c}</option>)}</select></label>}
        <div><span style={lab}>City · شہر{city && <button type="button" onClick={() => setCity("")} style={{ marginInlineStart: 8, border: 0, background: "none", color: GREEN, textDecoration: "underline", fontSize: 15, cursor: "pointer" }}>Clear</button>}</span><div style={{ marginTop: 5 }}><SearchPicker label="City" value={city} options={cities} onChange={setCity} fixed/></div></div>
        <label style={lab}>Education or work · تعلیم یا کام<input style={field} value={query} onChange={e => setQuery(e.target.value)} placeholder="Doctor, MBA…"/></label>
      </div></details>}
      {state === "loading" && <p role="status" style={text}>Loading profiles…</p>}
      {state === "failed" && <div role="alert" style={text}>Profiles could not be loaded. <button type="button" style={btn} onClick={() => setRetry(n => n + 1)}>Try again</button></div>}
      {state === "ok" && !cards.length && <div style={{ ...card, textAlign: "center" }}><h2 style={{ color: GREEN, fontSize: 21, marginTop: 0 }}>No profiles to show yet · ابھی کوئی پروفائل نہیں</h2><p style={text}>Profiles of other families appear here. · دوسرے خاندانوں کی پروفائلیں یہاں آئیں گی۔</p></div>}
      {state === "ok" && cards.length > 0 && <p role="status" style={{ ...text, fontWeight: 700 }}>{shown.length} {shown.length === 1 ? "profile" : "profiles"} <button type="button" aria-pressed={onlySaved} onClick={() => setOnlySaved(v => !v)} style={{ marginInlineStart: 10, minHeight: 44, borderRadius: 999, border: `1px solid ${GREEN}`, background: onlySaved ? GREEN : "white", color: onlySaved ? "white" : GREEN, padding: "8px 16px", fontSize: 16, fontWeight: 700, cursor: "pointer" }}>Saved · محفوظ ({cards.filter(c => saved.includes(c.profileCode)).length})</button></p>}
      {saveNote && <p role="status" style={{ ...text, color: "#7a4b00" }}>{saveNote}</p>}
      {!signedIn && saved.length > 0 && <p style={text}><strong>Sign in</strong> to keep saved profiles in your account. · لاگ اِن کریں تو محفوظ پروفائل آپ کے اکاؤنٹ میں رہیں گے۔</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))", gap: 14 }}>{shown.map(c => <article key={c.profileCode} style={card}>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}><CandidateAvatar gender={c.gender}/><div style={{ flex: 1, minWidth: 0 }}><strong style={{ color: GREEN, fontSize: 20 }}>{c.gender === "female" ? "Girl" : "Boy"}{c.age ? `, ${c.age}` : ""} · {c.gender === "female" ? "لڑکی" : "لڑکا"}</strong><div style={{ fontSize: 15, color: "#3d4c44", marginTop: 4 }}>{c.profileCode}</div>{c.memberFile && <div style={{ display: "inline-block", marginTop: 6, fontSize: 15, fontWeight: 700, borderRadius: 20, padding: "3px 11px", background: "#eef7f1", color: GREEN }}>Anjuman member · ممبر</div>}</div>
          <button type="button" aria-pressed={saved.includes(c.profileCode)} aria-label={`Save ${c.profileCode}`} onClick={() => toggleSaved(c.profileCode)} style={{ width: 46, height: 46, borderRadius: "50%", border: "1px solid #b9cfc1", background: "white", color: GREEN, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}><Bookmark size={21} fill={saved.includes(c.profileCode) ? GREEN : "none"}/></button></div>
        <dl style={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", gap: "6px 12px", fontSize: 16, lineHeight: 1.5, margin: "12px 0" }}>{([["Education", c.education], ["Work", c.profession], ["City", [c.city, c.country].filter(Boolean).join(", ")], ["Status", c.maritalStatus], ["Height", c.heightCm && heightText(c.heightCm)]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt style={{ color: "#3d4c44" }}>{k}</dt><dd style={{ margin: 0, fontWeight: 700, color: "#1f2b24", overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl>
        {[c.preferredAge, c.preferredEducation, c.preferredProfession, c.preferredCity].some(Boolean) && <div style={{ background: "#eef7f1", border: "1px solid #c4dccd", borderRadius: 10, padding: 12, marginBottom: 14 }}><strong style={{ color: GREEN, fontSize: 16 }}>Looking for · کیا ڈھونڈ رہے ہیں</strong><div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 8 }}>{([["Age", c.preferredAge], ["Education", c.preferredEducation], ["Work", c.preferredProfession], ["Area", c.preferredCity]] as const).filter(([, v]) => v).map(([k, v]) => <span key={k} style={{ background: "white", border: "1px solid #c4dccd", borderRadius: 14, padding: "5px 11px", fontSize: 15, color: "#1f2b24", overflowWrap: "anywhere" }}>{k}: <b>{v}</b></span>)}</div></div>}
        {c.photo && <p style={{ ...text, fontSize: 15, margin: "0 0 12px" }}>{PHOTO_NOTE[c.photo].en}</p>}
        <Link to={"/rishta/" + c.profileCode} style={{ ...btn, gap: 8, width: "100%", justifyContent: "center" }}><Heart size={19} fill="#ffd9d9" color="#ffd9d9" aria-hidden="true"/>View and send request · دیکھیں</Link>
      </article>)}</div>
    </section>;
}
const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.65, color: "#2f3d35", margin: "6px 0" };
const lab: React.CSSProperties = { display: "block", fontSize: 16, fontWeight: 700, color: GREEN };
const field: React.CSSProperties = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 5, border: "1px solid #8fa698", borderRadius: 9, padding: "11px 12px", minHeight: 48, fontSize: 16, background: "white", color: "#1f2b24", fontWeight: 400 };
const card: React.CSSProperties = { background: "white", border: "1px solid #cfdcd3", borderRadius: 13, padding: 18 };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", background: GREEN, color: "white", border: 0, borderRadius: 9, padding: "11px 16px", minHeight: 46, boxSizing: "border-box", fontSize: 16, fontWeight: 800, textDecoration: "none", cursor: "pointer" };
