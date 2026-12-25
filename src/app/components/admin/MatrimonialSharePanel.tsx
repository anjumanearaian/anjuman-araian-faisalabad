import { SaveCardButton } from "../matrimonial/ProfileQr";
import { useEffect, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { BasicCard, cardText, whatsappLink, facebookLink } from "../../lib/rishtaShare";

// AEA-MAT-03 / GOV-03/09. Staff view (admin, matrimonial manager / general secretary, super admin):
// how many candidates are available now, and share-ready basic cards for WhatsApp / social media.
// Only candidates who allowed group sharing appear; text never includes name, contact or photo.
type Data = { available: number; male: number; female: number; shareable: number; cards: (BasicCard & { id: string })[] };
const GREEN = "#1a4a2e";
export function MatrimonialSharePanel() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [lang, setLang] = useState<"ur" | "en">("ur"), [copied, setCopied] = useState("");
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  useEffect(() => { apiClient<Data>("/matrimonial/share-candidates", { cache: "no-store" }).then(setData).catch(e => setError(e?.message || "Unavailable")); }, []);
  async function copy(id: string, text: string) { try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(""), 2000); } catch { setError("Copy failed. Select the text manually."); } }
  async function share(c: BasicCard, text: string) { if (navigator.share) { try { await navigator.share({ title: c.profileCode, text, url: c.url }); } catch { /* cancelled */ } } else window.open(whatsappLink(text), "_blank", "noopener"); }
  if (error) return <section style={card}><p role="alert" style={{ color: "#b91c1c", fontSize: 15 }}>{error}</p></section>;
  if (!data) return <section style={card}><p style={{ fontSize: 15 }}>Loading available candidates…</p></section>;
  const list = data.cards.filter(c => gender === "all" || c.gender === gender);
  return <section style={card}>
    <h2 style={{ color: GREEN, marginTop: 0, fontSize: 22 }}>Available candidates · دستیاب رشتے</h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 16 }}>
      {([["Available now", data.available], ["Boys · لڑکے", data.male], ["Girls · لڑکیاں", data.female], ["Allowed to share", data.shareable]] as const).map(([k, v]) => <div key={k} style={{ background: "#f3f7f4", borderRadius: 10, padding: 14 }}><div style={{ fontSize: 14, color: "#556" }}>{k}</div><div style={{ fontSize: 28, fontWeight: 900, color: GREEN }}>{v}</div></div>)}
    </div>
    <p style={{ fontSize: 15, color: "#555", lineHeight: 1.7 }}>Only candidates who allowed sharing are listed. Files of members open at once. Other files come here after you approve them. The message contains basic details and the public card link; name, photo, phone and address are never included.</p>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 16px" }}>
      {(["all", "male", "female"] as const).map(g => <button key={g} type="button" aria-pressed={gender === g} onClick={() => setGender(g)} style={pill(gender === g)}>{g === "all" ? "All" : g === "male" ? "Boys" : "Girls"}</button>)}
      <button type="button" onClick={() => setLang(lang === "ur" ? "en" : "ur")} style={pill(false)}>{lang === "ur" ? "English text" : "اردو متن"}</button>
    </div>
    {list.length === 0 ? <p style={{ fontSize: 16 }}>No share-ready candidates yet. Approve verified profiles, enable them for matching, and ask candidates to allow group sharing in their privacy settings.</p> :
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 14 }}>{list.map(c => { const text = cardText(c, lang); return <article key={c.id} style={{ border: "1px solid #e3e8e4", borderRadius: 12, padding: 14 }}>
        <pre dir={lang === "ur" ? "rtl" : "ltr"} style={{ whiteSpace: "pre-wrap", fontFamily: '"Noto Naskh Arabic","Segoe UI",sans-serif', fontSize: 15, lineHeight: 1.8, margin: "0 0 10px", background: "#faf9f6", borderRadius: 8, padding: 10 }}>{text}</pre>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer" style={{ ...action, background: "#16a34a" }}>WhatsApp</a>
          <a href={facebookLink(c.url)} target="_blank" rel="noopener noreferrer" style={{ ...action, background: "#1d4ed8" }}>Facebook</a>
          <button type="button" onClick={() => copy(c.id, text)} style={{ ...action, background: "#374151" }}>{copied === c.id ? "Copied ✓" : "Copy text"}</button>
          <button type="button" onClick={() => share(c, text)} style={{ ...action, background: GREEN }}>Share…</button>
          <SaveCardButton card={c} style={{ ...action, background: "#7a5a16" }}/>
          <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ ...action, background: "white", color: GREEN, border: `1px solid ${GREEN}` }}>Open card</a>
        </div>
        <TeamButtons id={c.id} />
      </article>; })}</div>}
  </section>;
}
const card: React.CSSProperties = { background: "white", border: "1px solid #e9e3da", borderRadius: 14, padding: 20, marginBottom: 18 };
const pill = (on: boolean): React.CSSProperties => ({ minHeight: 44, padding: "8px 14px", borderRadius: 22, border: `1px solid ${GREEN}`, background: on ? GREEN : "white", color: on ? "white" : GREEN, fontWeight: 700, fontSize: 15, cursor: "pointer" });
const action: React.CSSProperties = { display: "inline-flex", alignItems: "center", minHeight: 44, padding: "8px 12px", borderRadius: 8, color: "white", textDecoration: "none", fontWeight: 700, fontSize: 15, border: 0, cursor: "pointer", boxSizing: "border-box" };

// Send the same group text to each alert recipient's WhatsApp (opens WhatsApp with the text ready).
function TeamButtons({ id }: { id: string }) {
  const [team, setTeam] = useState<Array<{ name: string; whatsapp: string | null }> | null>(null), [err, setErr] = useState("");
  if (!team) return <button type="button" onClick={() => apiClient<{ team: Array<{ name: string; whatsapp: string | null }> }>(`/matrimonial/${id}/team-share`, { cache: "no-store" }).then((d) => setTeam(d.team)).catch((e) => setErr(e?.message || "Unavailable"))} style={{ marginTop: 8, background: "none", border: 0, color: GREEN, textDecoration: "underline", cursor: "pointer", fontSize: 14, padding: 0 }}>{err || "Send to team on WhatsApp ▾"}</button>;
  const withPhone = team.filter((t) => t.whatsapp);
  return <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>{withPhone.length ? withPhone.map((t) => <a key={t.name} href={t.whatsapp!} target="_blank" rel="noopener noreferrer" style={{ ...action, background: "#15803d", fontSize: 13, padding: "6px 10px" }}>WhatsApp → {t.name}</a>) : <span style={{ fontSize: 13, color: "#777" }}>Add WhatsApp numbers in “Alert recipients” above.</span>}</div>;
}
