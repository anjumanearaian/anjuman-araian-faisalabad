import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { ProfileQr, SaveCardButton } from "../components/matrimonial/ProfileQr";
import { SendInterest } from "../components/matrimonial/SendInterest";
import { CandidateAvatar } from "../components/matrimonial/CandidateAvatar";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ShieldCheck, Lock, Share2, MessageCircle } from "lucide-react";
import { BasicCard, cardText, PHOTO_NOTE, whatsappLink, facebookLink } from "../lib/rishtaShare";

// AEA-MAT-03: public basic rishta card (/rishta/AAF-MAT-XXXXXXXX). Shown only when the verified adult
// candidate allowed group sharing; withdrawals take effect immediately (no caching).
const GREEN = "#1a4a2e", GOLD = "#c9a84c";
export function RishtaCardPage() {
  const { code = "" } = useParams();
  const [card, setCard] = useState<BasicCard | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");
  const [lang, setLang] = useState<"ur" | "en">("ur");
  useEffect(() => {
    let live = true;
    // Nested API paths are served through the site's /api/__proxy__ convention on Vercel.
    fetch("/api/__proxy__matrimonial__card__" + encodeURIComponent(code), { cache: "no-store", credentials: "omit" })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(j => { if (live) { setCard(j.card); setState("ok"); } })
      .catch(() => live && setState("missing"));
    return () => { live = false; };
  }, [code]);
  const ur = lang === "ur";
  if (state === "loading") return <div style={{ minHeight: 360, display: "grid", placeItems: "center", color: "#666", fontSize: 17 }}>Loading profile…</div>;
  if (state === "missing" || !card) return <section style={wrap}><div style={box}><h1 style={{ color: GREEN, fontSize: 24 }}>Profile not available</h1><p style={p}>This rishta profile is not public, has been withdrawn, or the link is incorrect.</p><Link to="/matrimonial" style={btn}>Matrimonial</Link></div></section>;
  const text = cardText(card, lang);
  const rows: [string, string | number | undefined][] = ur
    ? [["عمر", card.age && card.age + " سال"], ["قد", card.heightCm && card.heightCm + " سینٹی میٹر"], ["وزن", card.weightKg && card.weightKg + " کلوگرام"], ["تعلیم", card.education], ["پیشہ", card.profession], ["شہر", [card.city, card.country].filter(Boolean).join("، ")], ["ازدواجی حیثیت", card.maritalStatus], ["خاندان", card.familySetup], ["مطلوبہ عمر", card.preferredAge], ["مطلوبہ تعلیم", card.preferredEducation], ["مطلوبہ پیشہ", card.preferredProfession], ["مطلوبہ شہر", card.preferredCity]]
    : [["Age", card.age && card.age + " years"], ["Height", card.heightCm && card.heightCm + " cm"], ["Weight", card.weightKg && card.weightKg + " kg"], ["Education", card.education], ["Profession", card.profession], ["City", [card.city, card.country].filter(Boolean).join(", ")], ["Marital status", card.maritalStatus], ["Family", card.familySetup], ["Preferred age", card.preferredAge], ["Preferred education", card.preferredEducation], ["Preferred profession", card.preferredProfession], ["Preferred city", card.preferredCity]];
  return <><MatrimonialTabs/><section style={wrap}>
    <div style={box}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><div style={{ color: GOLD, fontWeight: 800, fontSize: 14, letterSpacing: .5 }}>ANJUMAN-E-ARAIAN FAISALABAD</div><h1 style={{ color: GREEN, margin: "4px 0", fontSize: 26 }}>{ur ? (card.gender === "female" ? "رشتہ برائے لڑکی" : "رشتہ برائے لڑکا") : (card.gender === "female" ? "Rishta for a girl" : "Rishta for a boy")}</h1><div style={{ fontSize: 16, color: "#555" }}>{card.profileCode}</div></div>
        <button type="button" onClick={() => setLang(ur ? "en" : "ur")} style={{ ...btn, background: "white", color: GREEN, border: `1px solid ${GREEN}` }}>{ur ? "English" : "اردو"}</button>
      </div>
      {card.verification && <div style={{ marginTop: 10 }}><div style={{ display: "inline-flex", gap: 6, alignItems: "center", background: "#dcfce7", color: "#166534", borderRadius: 20, padding: "6px 12px", fontWeight: 800, fontSize: 15 }}><ShieldCheck size={18} />{ur ? card.verification.ur : card.verification.en}</div><div style={{ fontSize: 13, color: "#667", marginTop: 4 }}>{ur ? "یہ صرف درج شدہ جانچ کی نشاندہی کرتا ہے؛ کسی کے کردار یا غیر جانچی گئی معلومات کی ضمانت نہیں۔" : "Shows only the check listed; not a guarantee of character or of information not checked."}</div></div>}
      {!card.verification && <div role="note" style={{ marginTop: 10, background: "#fff8e6", border: "1px solid #e0c476", color: "#5c4300", borderRadius: 10, padding: "8px 12px", fontSize: 16, lineHeight: 1.6 }}>{card.memberFile ? (ur ? "یہ فائل انجمن کے ممبر نے بھیجی ہے۔ دفتر نے شناختی کارڈ نہیں ملایا۔ خود بھی تسلی کریں۔" : "Sent by an Anjuman member. The office has not matched the CNIC. Please check for yourself too.") : ur ? "ابھی تصدیق نہیں ہوئی۔ دفتر کی جانچ باقی ہے۔" : "Not verified yet. The office has not checked this profile."}</div>}
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", marginTop: 16, flexWrap: "wrap" }}>
        <div aria-hidden="true" style={{ width: 120, height: 140, borderRadius: 12, background: "linear-gradient(160deg,#eef3ef,#dfe8e1)", display: "grid", placeItems: "center", color: GREEN, flexShrink: 0 }}><CandidateAvatar gender={card.gender} size={112}/></div>
        <dl dir={ur ? "rtl" : "ltr"} style={{ flex: 1, minWidth: 220, margin: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 14px", fontSize: 18, lineHeight: 1.6 }}>
          {rows.filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt style={{ color: "#667", fontWeight: 700 }}>{k}</dt><dd style={{ margin: 0, color: "#222", fontWeight: 700 }}><bdi dir={/[\u0600-\u06ff]/.test(String(v)) ? "rtl" : "ltr"}>{v}</bdi></dd></div>)}
        </dl>
      </div>
      {card.photo && <p style={{ ...p, fontWeight: 700, margin: "14px 0 0" }}>{PHOTO_NOTE[card.photo][ur ? "ur" : "en"]}</p>}
      <p style={{ ...p, background: "#f6f9f7", borderRadius: 10, padding: 12, marginTop: 16 }}><Lock size={15} style={{ verticalAlign: "-2px" }} /> {ur ? "تصویر، نام اور رابطہ نمبر صرف اس وقت دیا جاتا ہے جب دونوں خاندان دلچسپی کی تصدیق کر دیں۔" : "Photo, name and contact details are shared only after both families confirm interest."}</p>
      <SendInterest key={card.profileCode} code={card.profileCode} gender={card.gender} ur={ur}/>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <SaveCardButton card={card} style={{ ...btn, background: "#7a5a16" }}/>
        <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: "#16a34a" }}><MessageCircle size={18} />WhatsApp</a>
        <a href={facebookLink(card.url)} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: "#1d4ed8" }}><Share2 size={18} />Facebook</a>
      </div>
      <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 18, borderTop: "1px solid #e3e8e4", paddingTop: 16 }}><ProfileQr url={card.url} code={card.profileCode}/><p style={{ ...p, margin: 0 }}>{ur ? "یہ اس پروفائل کا اپنا کیو آر کوڈ ہے۔ اسے اسکین کر کے کوئی بھی فیملی یہیں سے دلچسپی بھیج سکتی ہے۔" : "This is the profile's own QR code. Any family can scan it and send interest from here."}</p></div>
      <p style={{ ...p, fontSize: 14, color: "#777", marginTop: 14 }}>{ur ? "اپنا رشتہ رجسٹر کروانے کے لیے انجمن کی رشتہ سروس میں سائن اِن کریں۔" : "To register a profile, sign in to the Anjuman matrimonial service."}</p>
    </div>
  </section></>;
}
const wrap: React.CSSProperties = { maxWidth: 760, margin: "32px auto", padding: "0 14px" };
const box: React.CSSProperties = { background: "white", border: "1px solid #e9e3da", borderRadius: 16, padding: "22px 20px", boxShadow: "0 6px 28px rgba(0,0,0,.06)", fontFamily: '"Noto Naskh Arabic","Noto Sans Arabic","Segoe UI",Tahoma,sans-serif' };
const p: React.CSSProperties = { fontSize: 16, lineHeight: 1.8, color: "#444" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 7, background: GREEN, color: "white", textDecoration: "none", borderRadius: 9, padding: "12px 16px", minHeight: 48, fontWeight: 800, fontSize: 16, border: 0, cursor: "pointer", boxSizing: "border-box" };
