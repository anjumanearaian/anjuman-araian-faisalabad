// GOV-03/09: after scanning a card, sign in and send interest to exactly that profile.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Heart } from "lucide-react";
import { fetchMyMatrimonialProfiles, type MatrimonialProfile } from "../../lib/matrimonialStore";
import { apiClient } from "../../lib/apiClient";
import { PasswordlessSignIn } from "../PasswordlessSignIn";
const GREEN = "#1a4d2e";
export function SendInterest({ code, gender, ur }: { code: string; gender: string; ur: boolean }) {
  const [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem("araian_member_token"))), [open, setOpen] = useState(false), [mine, setMine] = useState<MatrimonialProfile[] | null>(null), [from, setFrom] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [bad, setBad] = useState(false), [done, setDone] = useState(false);
  const say = (e: string, u: string) => ur ? u : e;
  useEffect(() => {
    if (!open || !signedIn) return; let live = true; setBad(false); setMsg("");
    fetchMyMatrimonialProfiles().then(all => { if (!live) return; setMine(all); const ok = all.filter(usable); setFrom(ok[0]?.id || ""); }).catch((e: any) => { if (!live) return; if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setSignedIn(false); } else { setBad(true); setMsg(say("Your files could not be loaded. Please try again.", "آپ کی فائلیں نہیں کھل سکیں۔ دوبارہ کوشش کریں۔")); setOpen(false); } });
    return () => { live = false; };
  }, [open, signedIn]);
  const usable = (p: MatrimonialProfile) => p.status === "approved" && p.showOnPortal === true && p.gender !== gender, ready = (mine || []).filter(usable), own = (mine || []).some(p => p.profileCode === code);
  const send = async () => {
    setBusy(true); setBad(false); setMsg("");
    try { await apiClient("/matrimonial/match-requests", { method: "POST", body: JSON.stringify({ requesterProfileId: from, targetProfileCode: code }) }); setDone(true); }
    catch (e: any) { setBad(true); setMsg(e?.message || say("Interest could not be sent.", "دلچسپی نہیں بھیجی جا سکی۔")); }
    finally { setBusy(false); }
  };
  if (done) return <div role="status" style={box}><strong style={{ color: GREEN, fontSize: 18 }}>{say("Your request was sent.", "آپ کی درخواست بھیج دی گئی۔")}</strong><p style={txt}>{say("It is on the other family's page now. When they say yes, both of you can see each other's profile. You will get an email.", "یہ دوسری فیملی کے ڈیش بورڈ پر پہنچ گئی ہے۔ وہ ہاں کریں گے تو دونوں ایک دوسرے کی پروفائل دیکھ سکیں گے۔ آپ کو ای میل بھی آئے گی۔")}</p><Link to="/matrimonial/requests" style={btn}>{say("My requests", "میری درخواستیں")}</Link></div>;
  return <div style={{ margin: "14px 0" }}>{!open && <button type="button" style={{ ...btn, fontSize: 19, minHeight: 56, width: "100%", justifyContent: "center", gap: 10 }} onClick={() => setOpen(true)}><Heart size={22} fill="#ffd9d9" color="#ffd9d9" aria-hidden="true"/>{say("I am interested", "مجھے اس رشتے میں دلچسپی ہے")}</button>}
    {open && <div style={box}>
      {!signedIn ? <><strong style={{ color: GREEN, fontSize: 18 }}>{say("Sign in to send your interest", "دلچسپی بھیجنے کے لیے لاگ اِن کریں")}</strong><div dir="ltr"><PasswordlessSignIn compact onAuthenticated={() => setSignedIn(true)}/></div></>
        : mine === null ? <p role="status" style={txt}>{say("Loading your files…", "آپ کی فائلیں کھل رہی ہیں…")}</p>
        : own ? <p style={txt}>{say("This is your own file.", "یہ آپ کی اپنی فائل ہے۔")}</p>
        : !ready.length ? <><p style={txt}>{mine.some(p => p.gender !== gender) ? say("Your file is not approved yet. You can send interest after the office approves it.", "آپ کی فائل ابھی منظور نہیں ہوئی۔ دفتر کی منظوری کے بعد آپ دلچسپی بھیج سکیں گے۔") : say("First make a file for your son, daughter, brother, sister or yourself.", "پہلے اپنی، یا اپنے بیٹے، بیٹی، بھائی یا بہن کی فائل بنائیں۔")}</p><Link to={mine.some(p => p.gender !== gender) ? "/matrimonial" : "/matrimonial/new"} style={btn}>{mine.some(p => p.gender !== gender) ? say("My file", "میری فائل") : say("Make a file", "فائل بنائیں")}</Link></>
        : <>{ready.length > 1 ? <label style={{ ...txt, display: "block", fontWeight: 700 }}>{say("Who is this for?", "یہ کس کے لیے ہے؟")}<select value={from} onChange={e => setFrom(e.target.value)} style={{ display: "block", width: "100%", minHeight: 48, fontSize: 17, borderRadius: 9, border: "1px solid #8fa698", padding: 10, marginTop: 6, background: "white" }}>{ready.map(p => <option key={p.id} value={p.id}>{p.name} · {p.profileCode}</option>)}</select></label> : <p style={txt}>{say("Sending for:", "یہ دلچسپی ان کی طرف سے جائے گی:")} <strong>{ready[0].name}</strong></p>}
          <p style={txt}>{say("They see only your basic facts first. When they say yes, both profiles open.", "پہلے انہیں صرف بنیادی معلومات نظر آئیں گی۔ وہ ہاں کریں تو دونوں پروفائل کھل جائیں گی۔")}</p>
          <button type="button" disabled={busy || !from} style={{ ...btn, opacity: busy ? .6 : 1 }} onClick={() => void send()}>{busy ? "…" : say("Send request", "درخواست بھیجیں")}</button></>}
    </div>}
    {msg && <p role={bad ? "alert" : "status"} style={{ ...txt, color: bad ? "#8f1d12" : GREEN, fontWeight: 700 }}>{msg}</p>}</div>;
}
const box: React.CSSProperties = { border: "2px solid #9cc7ac", background: "#f3faf5", borderRadius: 12, padding: 16 };
const txt: React.CSSProperties = { fontSize: 17, lineHeight: 1.8, color: "#2f3d35", margin: "8px 0" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", background: GREEN, color: "white", border: 0, borderRadius: 9, padding: "12px 18px", minHeight: 48, boxSizing: "border-box", fontSize: 17, fontWeight: 800, textDecoration: "none", cursor: "pointer" };
