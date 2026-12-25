// GOV-06/09: the finished profile. "/matrimonial/biodata/:id" is the family's own file, "/matrimonial/requests/:requestId" the other family after both said yes.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { Biodata } from "../components/matrimonial/Biodata";
import { galleryOf } from "../components/matrimonial/CandidatePhotos";
import { BiodataShare } from "../components/matrimonial/BiodataShare";
import { PhotoSwitch } from "../components/matrimonial/PhotoSwitch";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { fetchMyMatchRequests, fetchMyMatrimonialProfiles } from "../lib/matrimonialStore";
const GREEN = "#1a4d2e";
export function MatrimonialBiodataPage() {
  const { id = "", requestId = "" } = useParams(), [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem("araian_member_token"))), [view, setView] = useState<any>(null), [state, setState] = useState<"loading" | "ok" | "missing" | "failed">("loading"), [retry, setRetry] = useState(0);
  useEffect(() => { document.body.classList.add("bio-print"); return () => document.body.classList.remove("bio-print"); }, []);
  useEffect(() => {
    if (!signedIn) return; let live = true; setState("loading");
    const load = requestId
      ? fetchMyMatchRequests().then((all: any[]) => { const r = all.find(x => x.id === requestId); return r && r.status === "accepted" && !r.past && r.counterpart?.name ? { request: r, person: r.counterpart, photos: [r.counterpart.photoUrl, ...(r.counterpart.gallery || [])].filter(Boolean), contact: r.counterpart.contact, references: r.counterpart.references } : null; })
      : fetchMyMatrimonialProfiles().then((all: any[]) => { const p = all.find(x => x.id === id); return p ? { own: true, person: { ...p, weightKg: p.profileData?.weightKg }, photos: [p.photoUrl, ...galleryOf(p.profileData).map(g => g.url)].filter(Boolean), contact: p.contact, references: p.profileData?.references } : null; });
    load.then(v => { if (live) { setView(v); setState(v ? "ok" : "missing"); } }).catch((e: any) => { if (!live) return; if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setSignedIn(false); } else setState("failed"); });
    return () => { live = false; };
  }, [id, requestId, signedIn, retry]);
  const back = requestId ? "/matrimonial/requests" : "/matrimonial";
  return <div><div className="no-print"><MatrimonialTabs/></div>
    <section className="bio-page" style={{ maxWidth: 920, margin: "0 auto", padding: "22px 16px 60px" }}>
      <div className="no-print" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <Link to={back} style={btn}><ArrowLeft size={18}/>Back · واپس</Link>
        {state === "ok" && <button type="button" onClick={() => window.print()} style={{ ...btn, background: GREEN, color: "white" }}><Printer size={18}/>Print · پرنٹ</button>}
      </div>
      {!signedIn ? <div style={box}><h1 style={{ color: GREEN, fontSize: 24, marginTop: 0 }}>Please sign in</h1><PasswordlessSignIn compact onAuthenticated={() => setSignedIn(true)}/></div>
        : state === "loading" ? <p role="status" style={text}>Loading…</p>
        : state === "failed" ? <div role="alert" style={box}><p style={text}>The profile could not be loaded.</p><button type="button" style={btn} onClick={() => setRetry(n => n + 1)}>Try again · دوبارہ</button></div>
        : state === "missing" ? <div style={box}><p style={text}>This profile is not open for you now. It opens when both families say yes. · یہ پروفائل دونوں خاندانوں کی منظوری سے کھلتی ہے۔</p></div>
        : <>{view.request && <div className="no-print"><PhotoSwitch request={view.request} onChanged={() => setRetry(n => n + 1)}/></div>}{view.own && <div className="no-print" style={{ marginBottom: 16 }}><BiodataShare profile={view.person}/></div>}<Biodata {...view}/></>}
    </section></div>;
}
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, border: `1px solid ${GREEN}`, background: "white", color: GREEN, borderRadius: 9, padding: "10px 16px", minHeight: 48, boxSizing: "border-box", fontSize: 17, fontWeight: 700, textDecoration: "none", cursor: "pointer" };
const box: React.CSSProperties = { background: "white", border: "1px solid #cfdcd3", borderRadius: 14, padding: 20 };
const text: React.CSSProperties = { fontSize: 17, lineHeight: 1.7, color: "#2f3d35" };
