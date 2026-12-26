// GOV-02/03/09: the family's own files, and everybody who sent, received or accepted a request. In the portal and on the Matrimonial page.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bookmark, FileText, Heart, Pencil, Search, UserPlus } from "lucide-react";
import { apiClient } from "../../lib/apiClient";
import { fetchMyMatchRequests, fetchMyMatrimonialProfiles, type MatchRequestView, type MatrimonialProfile } from "../../lib/matrimonialStore";
import { CandidateAvatar } from "./CandidateAvatar";
import { focusOf, PhotoFrame } from "./PhotoFrame";

const GREEN = "#1a4d2e";
export const toneOf = (p: MatrimonialProfile) => p.status === "approved" && p.showOnPortal ? ["#dcfce7", "#14532d", "Open · کھلی ہے"] : p.status === "rejected" ? ["#fee2e2", "#8f1d12", "Not accepted · قبول نہیں"] : p.status === "approved" ? ["#e8ecea", "#33463a", "Hidden · چھپی ہوئی"] : ["#fff3cf", "#5c4300", "Waiting for the office · دفتر میں"];
const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const GROUPS: Array<{ title: string; bg: string; color: string; has: (r: MatchRequestView) => boolean }> = [
  { title: "Wants your answer · آپ کے جواب کے منتظر", bg: "#fff3cf", color: "#5c4300", has: (r) => !r.past && r.direction === "incoming" && r.status !== "accepted" && ["awaiting_target", "pending_admin"].includes(r.status) },
  { title: "Both said yes · دونوں راضی", bg: "#dcfce7", color: "#14532d", has: (r) => !r.past && r.status === "accepted" },
  { title: "You sent, no answer yet · آپ نے بھیجی، جواب باقی", bg: "#dbeafe", color: "#1e3a8a", has: (r) => !r.past && r.direction === "outgoing" && ["awaiting_target", "pending_admin"].includes(r.status) },
  { title: "Said no or closed · انکار یا بند", bg: "#eceff0", color: "#33463a", has: (r) => Boolean(r.past) || ["declined", "rejected", "closed"].includes(r.status) },
];

/** The people of these files. Only the number of families that saved a file is told, never who they are. */
export function MyFamilies({ profiles, requests }: { profiles: MatrimonialProfile[]; requests: MatchRequestView[] }) {
  const [savedBy, setSavedBy] = useState<Record<string, number>>({});
  useEffect(() => { let live = true; apiClient<{ savedBy?: Record<string, number> }>("/matrimonial/saved").then((r) => { if (live) setSavedBy(r.savedBy || {}); }).catch(() => undefined); return () => { live = false; }; }, []);
  if (!profiles.length) return null;
  const groups = GROUPS.map((g) => ({ ...g, rows: requests.filter(g.has) })).filter((g) => g.rows.length), nameOf = (r: MatchRequestView) => profiles.find((p) => p.id === (r.direction === "incoming" ? r.targetProfileId : r.requesterProfileId)), kept = profiles.filter((p) => savedBy[p.profileCode || ""]);
  return <section aria-label="Interested families" style={{ background: "white", border: "1px solid #cfdcd3", borderRadius: 13, padding: 18, marginTop: 18 }}>
    <h2 style={{ color: GREEN, fontSize: 22, fontWeight: 800, margin: "0 0 6px" }}>Interested families · دلچسپی والے خاندان</h2>
    {kept.map((p) => <p key={p.id} style={{ ...text, display: "flex", gap: 8, alignItems: "center" }}><Bookmark size={20} fill={GREEN} color={GREEN} aria-hidden />{savedBy[p.profileCode!]} {savedBy[p.profileCode!] === 1 ? "family has" : "families have"} saved {profiles.length > 1 ? <bdi>{p.name}</bdi> : "your file"}. · {savedBy[p.profileCode!]} خاندان نے پسند کر کے محفوظ کی</p>)}
    {!groups.length && <p style={text}>No request yet. When a family sends one, it shows here. · ابھی کوئی درخواست نہیں۔ جب آئے گی تو یہاں نظر آئے گی۔</p>}
    {groups.map((g) => <div key={g.title} style={{ marginTop: 14 }}><h3 style={{ display: "inline-block", background: g.bg, color: g.color, borderRadius: 18, padding: "4px 14px", fontSize: 16, fontWeight: 700, margin: "0 0 4px" }}>{g.title} ({g.rows.length})</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{g.rows.map((r) => { const p = r.counterpart as any, own = nameOf(r), named = r.status === "accepted" && !r.past && p.name; return <li key={r.id} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "12px 0", borderTop: "1px solid #e1e9e4" }}>
        <CandidateAvatar gender={p.gender} size={52} locked={!named} />
        <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 16, lineHeight: 1.55, color: "#2f3d35" }}><strong style={{ color: "#17301f", fontSize: 17 }}><bdi>{named || `${p.gender === "female" ? "Girl · لڑکی" : p.gender === "male" ? "Boy · لڑکا" : "File"}${p.age ? `, ${p.age}` : ""}`}</bdi></strong><br />{[p.education, p.city, p.profileCode].filter(Boolean).join(" · ")}<br /><span style={{ fontSize: 15 }}>{r.direction === "incoming" ? "Received · موصول" : "Sent · بھیجی"} {day(r.createdAt)}{profiles.length > 1 && own ? <> · for <bdi>{own.name}</bdi></> : ""}</span></span>
        {!r.past && <Link to={named ? "/matrimonial/requests/" + r.id : "/matrimonial/requests"} style={button}>{named ? "See profile · دیکھیں" : r.direction === "incoming" && r.status === "awaiting_target" ? "Answer · جواب دیں" : "Open · کھولیں"}</Link>}</li>; })}</ul></div>)}
  </section>;
}

/** The matrimonial part of the member portal: own files first, then the families, then the way to all profiles. */
export function MyRishtaPortal() {
  const [profiles, setProfiles] = useState<MatrimonialProfile[] | null>(null), [requests, setRequests] = useState<MatchRequestView[]>([]), [error, setError] = useState(""), [again, setAgain] = useState(0);
  useEffect(() => { let live = true; setError(""); fetchMyMatrimonialProfiles().then((r) => { if (live) setProfiles(r); }).catch((e) => { if (live) setError(e?.message || "Your files could not be loaded."); }); fetchMyMatchRequests().then((r) => { if (live) setRequests(r); }).catch(() => undefined); return () => { live = false; }; }, [again]);
  return <div>
    <h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 24, margin: "0 0 14px" }}>My Rishta · میرا رشتہ</h3>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18 }}><Link to="/matrimonial/new" style={button}><UserPlus size={19} aria-hidden />New file · نئی فائل</Link><Link to="/matrimonial#profiles" style={plain}><Search size={19} aria-hidden />See profiles · رشتے دیکھیں</Link><Link to="/matrimonial/requests" style={plain}><Heart size={19} aria-hidden />Requests · درخواستیں</Link></div>
    {error && <p role="alert" style={{ ...text, color: "#8f1d12" }}>{error} <button type="button" onClick={() => setAgain(again + 1)} style={{ ...plain, cursor: "pointer" }}>Try again</button></p>}
    {!profiles && !error && <p role="status" style={text}>Loading your files…</p>}
    {profiles && !profiles.length && <p style={text}>No file is connected to this account. If the office made your file, or you used another email, please ask the office to connect it. · اس اکاؤنٹ میں کوئی فائل نہیں۔ اگر فائل دفتر نے بنائی تھی یا دوسری ای میل سے بنی تھی تو دفتر سے کہیں کہ اسے جوڑ دے۔</p>}
    <div style={{ display: "grid", gap: 12 }}>{profiles?.map((p) => { const [bg, color, label] = toneOf(p); return <article key={p.id} aria-label={`File of ${p.name || "candidate"}`} style={{ border: "1px solid #cfdcd3", borderRadius: 13, padding: 16, display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
      {p.photoUrl ? <PhotoFrame src={p.photoUrl} alt={p.name || "Candidate"} width={84} focus={focusOf(p.profileData?.photoFocus, p.photoUrl)} /> : <CandidateAvatar gender={p.gender} size={76} locked={false} />}
      <div style={{ flex: "1 1 220px", minWidth: 0 }}><span style={{ display: "inline-block", background: bg, color, borderRadius: 18, padding: "3px 12px", fontSize: 15, fontWeight: 700 }}>{label}</span><h4 style={{ margin: "6px 0 0", fontSize: 20, color: "#17301f" }}><bdi>{p.name || "Candidate"}</bdi></h4><p style={{ ...text, margin: 0 }}>{[p.age && `${p.age} years`, p.city, p.profileCode].filter(Boolean).join(" · ")}</p></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><Link to={`/matrimonial/new?profileId=${encodeURIComponent(p.id)}`} style={button}><Pencil size={18} aria-hidden />Edit · تبدیلی</Link><Link to={"/matrimonial/biodata/" + encodeURIComponent(p.id)} style={plain}><FileText size={18} aria-hidden />Biodata · بائیو ڈیٹا</Link></div></article>; })}</div>
    {profiles && <MyFamilies profiles={profiles} requests={requests} />}
  </div>;
}
const text: React.CSSProperties = { fontSize: 16, lineHeight: 1.65, color: "#2f3d35", margin: "6px 0" };
const button: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 46, boxSizing: "border-box", padding: "9px 16px", borderRadius: 9, border: `1px solid ${GREEN}`, background: GREEN, color: "white", fontSize: 16, fontWeight: 700, textDecoration: "none" };
const plain: React.CSSProperties = { ...button, background: "white", color: GREEN };
