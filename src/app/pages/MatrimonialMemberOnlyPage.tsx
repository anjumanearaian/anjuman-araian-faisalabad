import { ProfileQr } from "../components/matrimonial/ProfileQr";
import { galleryOf, PhotoControls } from "../components/matrimonial/CandidatePhotos";
import { focusOf, PhotoFrame } from "../components/matrimonial/PhotoFrame";
import { CandidateAvatar } from "../components/matrimonial/CandidateAvatar";
import { LawyerList } from "../components/matrimonial/LawyerList";
import type { FeeQuote } from "../components/matrimonial/MatrimonialFormDialogs";
import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { BiodataShare } from "../components/matrimonial/BiodataShare";
import { RishtaList } from "../components/matrimonial/RishtaList";
import { OutcomeForm, Stars } from "../components/matrimonial/OutcomeForm";
import { CandidatePrivacyControls, ReportConcern } from "../components/matrimonial/CandidatePrivacyControls";
import {apiClient} from "../lib/apiClient";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { ArrowRight, ChevronDown, FileText, Gift, Globe2, Heart, HeartHandshake, MapPin, Pencil, Search, UserPlus, UserRound, Users } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import {LegacyConsentAcknowledgement} from "../components/admin/LegacyConsentEvidence";
import { fetchMyMatchRequests, fetchMyMatrimonialProfiles, fetchPublicMatrimonialStats, MatchRequestView, MatrimonialProfile, MatrimonialPublicStats } from "../lib/matrimonialStore";
import { fileStatusText } from "../lib/matrimonialStatus";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

export function MatrimonialMemberOnlyPage() {
  const t = usePageText("headings");
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const [profiles, setProfiles] = useState<MatrimonialProfile[]>([]);
  const [stats, setStats] = useState<MatrimonialPublicStats>({ total: 0, pakistan: 0, overseas: 0, verified: 0, privacy: "" });
  const [requests, setRequests] = useState<MatchRequestView[]>([]), [quote, setQuote] = useState<FeeQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const publicStats = await fetchPublicMatrimonialStats();
      setStats(publicStats);
      if (authenticated) {
        try {
          setProfiles(await fetchMyMatrimonialProfiles());
          // Extra lines on the page; the files are shown also when these cannot be loaded.
          fetchMyMatchRequests().then(setRequests).catch(() => undefined);
          apiClient<FeeQuote>("/matrimonial/service-quote").then(setQuote).catch(() => undefined);
        }
        catch (e: any) {
          if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setAuthenticated(false); setProfiles([]); }
          else throw e;
        }
      }
    } catch (e: any) { setError(e?.message || "Matrimonial service could not be loaded."); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [authenticated]);
  // Old links to the list land on the list, after the files above it are drawn.
  const { hash } = useLocation();
  useEffect(() => { if (hash === "#profiles" && !loading) document.getElementById("profiles")?.scrollIntoView(); }, [hash, loading]);

  const waiting = requests.filter(r => r.direction === "incoming" && r.status === "awaiting_target" && !r.past).length;
  const fees = quote ? { member: quote.schedule?.member, nonMember: quote.schedule?.nonMember } : stats.fees || null, member = quote?.isMember;
  return (
    <div>
      <PageHeader title={t.matrimonial_title} subtitle={t.matrimonial_subtitle} breadcrumb={["Home", "Matrimonial"]}/>
      <MatrimonialTabs/>
      <section className="my-file" style={{ maxWidth: 1040, margin: "0 auto", padding: "26px 16px 70px" }}>
        {error && <div role="alert" style={{ background: "#fee2e2", color: "#8f1d12", borderRadius: 10, padding: 14, marginBottom: 18, fontSize: 16 }}>{error}</div>}
        {!authenticated ? <>
          <div className="mat-gate">
            <div style={card}>
              <h2 style={{ ...heading, marginTop: 0 }}>How it works · طریقہ</h2>
              <ol className="how-list">
                <li><FileText size={24} aria-hidden="true"/><span><b>Fill the form</b> for yourself or a grown-up relative<em lang="ur" dir="rtl">اپنے یا بالغ عزیز کے لیے فارم بھریں</em></span></li>
                <li><Heart size={24} aria-hidden="true"/><span><b>Send a request</b> to a profile you like<em lang="ur" dir="rtl">پسند آنے والی پروفائل کو درخواست بھیجیں</em></span></li>
                <li><UserRound size={24} aria-hidden="true"/><span><b>They say yes</b> and both profiles open<em lang="ur" dir="rtl">وہ ہاں کریں تو دونوں پروفائل کھل جاتی ہیں</em></span></li>
              </ol>
              <p style={body}>Name, photo and number are never public. · نام، تصویر اور نمبر کبھی عام نہیں ہوتے۔</p>
              <FeeLine fees={fees}/>
            </div>
            <div style={card}><h2 style={{ ...heading, marginTop: 0 }}>Sign in · لاگ اِن</h2><p style={body}>Members: use the email in your member record. · ممبر اپنی ممبرشپ والی ای میل لکھیں۔</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/>
              <JoinBox free={fees?.member === 0}/></div>
          </div>
          <div className="mat-stats"><Stat icon={<Users size={22}/>} title="Open profiles · کھلی پروفائلیں" value={stats.total}/><Stat icon={<MapPin size={22}/>} title="Pakistan · پاکستان" value={stats.pakistan}/><Stat icon={<Globe2 size={22}/>} title="Abroad · بیرونِ ملک" value={stats.overseas}/></div>
        </> : <>
          {member === true && fees?.member === 0 && <p role="note" className="free-line"><Gift size={22} aria-hidden="true"/><span><b>You are a member. This service is free for you for now.</b><em lang="ur" dir="rtl">آپ ممبر ہیں۔ یہ سروس آپ کے لیے فی الحال مفت ہے۔</em></span></p>}
          {member === false && <JoinBox free={fees?.member === 0}/>}
          {waiting > 0 && <Link to="/matrimonial/requests" className="wait-line"><Heart size={26} aria-hidden="true"/><span><b>{waiting} {waiting === 1 ? "family is" : "families are"} waiting for your answer</b><em lang="ur" dir="rtl">{waiting} خاندان آپ کے جواب کے منتظر ہیں</em></span><ArrowRight size={24} aria-hidden="true"/></Link>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 18px" }}>
            <Link to="/matrimonial/new" style={profiles.length ? secondaryLink : primaryLink}><UserPlus size={19}/> New file · نئی فائل</Link>
            <a href="#profiles" style={profiles.length ? primaryLink : secondaryLink}><Search size={19}/> See profiles · رشتے دیکھیں</a>
          </div>
          <ClosedFiles/>
          {loading ? <div role="status" style={{ padding: 36, textAlign: "center", color: "#3d4c44", fontSize: 17 }}>Loading your files…</div> : profiles.length ? <MyFiles profiles={profiles} requests={requests}/>
            : <div style={{ ...card, textAlign: "center", padding: 34 }}><Heart size={36} color={GOLD}/><h2 style={heading}>No file yet · ابھی کوئی فائل نہیں</h2><p style={body}>Fill the form once. You can change it at any time. Is an older file missing here? Please contact the office. Do not send a second form. · پرانی فائل نظر نہ آئے تو دفتر سے بات کریں، دوسرا فارم نہ بھیجیں۔</p><Link to="/matrimonial/new" style={primaryLink}><UserPlus size={19}/> Fill the form · فارم بھریں</Link></div>}
        </>}
        <RishtaList own={profiles.map(p => p.profileCode || "")}/>
        {authenticated && <div style={{ marginTop: 26 }}><LegacyConsentAcknowledgement/><ReportConcern/></div>}
      </section>
      <style>{CSS}</style>
    </div>
  );
}

/** One file: the whole card. More files: one line for each, and only the one that is wanted opens, so nothing repeats down the page. */
function MyFiles({ profiles, requests }: { profiles: MatrimonialProfile[]; requests: MatchRequestView[] }) {
  const count = (p: MatrimonialProfile) => requests.filter(r => !r.past && (r.requesterProfileId === p.id || r.targetProfileId === p.id)).length;
  const live = (p: MatrimonialProfile) => p.status === "approved" && p.showOnPortal ? 0 : p.status === "pending" ? 1 : 2, sorted = [...profiles].sort((a, b) => live(a) - live(b));
  const [shown, setShown] = useState(sorted.find(p => live(p) === 0)?.id || "");
  if (sorted.length === 1) return <FileCard p={sorted[0]} count={count(sorted[0])}/>;
  return <section aria-label="My files"><h2 style={{ ...heading, marginTop: 0 }}>My files · میری فائلیں ({sorted.length})</h2><div style={{ display: "grid", gap: 10 }}>{sorted.map(p => { const [bg, color, label] = toneOf(p), open = shown === p.id; return <div key={p.id}>{open ? <FileCard p={p} count={count(p)} onClose={() => setShown("")}/>
    : <button type="button" className="file-row" aria-expanded={false} onClick={() => setShown(p.id)}><span style={{ flex: "1 1 170px", minWidth: 0 }}><b><bdi>{p.name || "Candidate"}</bdi></b><small>{p.profileCode}</small></span><span style={{ background: bg, color, borderRadius: 20, padding: "3px 12px", fontSize: 15, fontWeight: 700 }}>{label}</span><ChevronDown size={24} aria-hidden="true"/></button>}</div>; })}</div></section>;
}
const toneOf = (p: MatrimonialProfile) => p.status === "approved" && p.showOnPortal ? ["#dcfce7", "#14532d", "Open · کھلی ہے"] : p.status === "rejected" ? ["#fee2e2", "#8f1d12", "Not accepted · قبول نہیں"] : p.status === "approved" ? ["#e8ecea", "#33463a", "Hidden · چھپی ہوئی"] : ["#fff3cf", "#5c4300", "Waiting for the office · دفتر میں"];
function FileCard({ p, count, onClose }: { p: MatrimonialProfile; count: number; onClose?: () => void }) {
  const open = p.status === "approved" && p.showOnPortal, tone = toneOf(p);
  const id = encodeURIComponent(p.id), photos = (p.photoUrl ? 1 : 0) + galleryOf(p.profileData).length;
  return <article style={{ ...card, padding: 0, overflow: "hidden" }} aria-label={`File of ${p.name || "candidate"}`}>
    <div className="file-top" style={{ position: "relative" }}>
      {onClose && <button type="button" aria-label="Close this file · بند کریں" onClick={onClose} style={{ position: "absolute", top: 10, insetInlineEnd: 10, width: 46, height: 46, borderRadius: "50%", border: "1px solid #c4dccd", background: "white", color: GREEN, display: "grid", placeItems: "center", cursor: "pointer" }}><ChevronDown size={24} style={{ transform: "rotate(180deg)" }}/></button>}
      {p.photoUrl ? <PhotoFrame src={p.photoUrl} alt={p.name || "Candidate"} width={132} focus={focusOf(p.profileData?.photoFocus, p.photoUrl)}/> : <CandidateAvatar gender={p.gender} size={116} locked={false}/>}
      <div style={{ minWidth: 0 }}>
        <span style={{ display: "inline-block", background: tone[0], color: tone[1], borderRadius: 20, padding: "4px 14px", fontSize: 16, fontWeight: 700 }}>{tone[2]}</span>
        <h2 style={{ margin: "8px 0 2px", color: "#17301f", fontSize: 26, fontWeight: 800, lineHeight: 1.3, overflowWrap: "anywhere" }}><bdi>{p.name || "Candidate"}</bdi></h2>
        <p style={{ ...body, margin: 0 }}>{[`${p.age} years`, p.education, p.city].filter(Boolean).join(" · ")}</p>
        <p style={{ ...body, margin: 0, fontSize: 16 }}>{p.profileCode}</p>
      </div>
    </div>
    <p style={{ ...body, margin: 0, padding: "0 20px 16px" }}>{fileStatusText(p)}</p>
    <nav className="file-tiles" aria-label="Main actions">
      <Link to={"/matrimonial/requests"}><Heart size={26} aria-hidden="true"/><b>Requests{count ? ` (${count})` : ""}</b><span lang="ur">درخواستیں</span></Link>
      {open ? <Link to={`/matrimonial/matches?profileId=${id}`}><HeartHandshake size={26} aria-hidden="true"/><b>Matches</b><span lang="ur">میچ</span></Link> : <span className="off" aria-disabled="true"><HeartHandshake size={26} aria-hidden="true"/><b>Matches</b><span>when open</span></span>}
      <Link to={"/matrimonial/biodata/" + id}><FileText size={26} aria-hidden="true"/><b>Biodata</b><span lang="ur">بائیو ڈیٹا</span></Link>
      <Link to={`/matrimonial/new?profileId=${id}`}><Pencil size={26} aria-hidden="true"/><b>Edit</b><span lang="ur">تبدیلی</span></Link>
    </nav>
    <div style={{ padding: "0 20px 18px" }}><BiodataShare profile={p}/></div>
    <div className="file-more">
      <More title={`Photos · تصویریں (${photos})`}><PhotoControls profile={p}/></More>
      {p.profileCode && <More title="My card and QR code · میرا کارڈ"><div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}><ProfileQr url={"https://anjumanearaian.org/rishta/" + p.profileCode} code={p.profileCode} size={120}/><div style={{ flex: "1 1 200px" }}>{open ? <><p style={{ ...body, margin: "0 0 10px" }}>Scanning it opens your card with the basic facts. · اسکین کرنے پر آپ کا کارڈ کھلتا ہے۔</p><Link to={"/rishta/" + p.profileCode} style={secondaryLink}>Open my card · میرا کارڈ</Link></> : <p style={{ ...body, margin: 0 }}>It works when your file is open. · فائل کھلی ہو تو کام کرے گا۔</p>}</div></div></More>}
      <More title="Lawyers · وکلا کی فہرست"><LawyerList/></More>
      {p.feeAmount !== 0 && <More title="Fee · فیس"><ServiceBalance id={p.id}/></More>}
      <More title="Hide or close this file · چھپائیں یا بند کریں">{p.profileData?.outcomeReport ? <p role="status" style={{ ...body, background: "#fff8e6", padding: 12, borderRadius: 8 }}>You told us: <strong>{REPORTS[p.profileData.outcomeReport.result]}</strong>. The office will close this file.</p> : <OutcomeForm id={p.id} onSaved={() => window.location.reload()}/>}
        <CandidatePrivacyControls id={p.id} visible={Boolean(p.showOnPortal)} canResume={Boolean(p.privacyData?.pausedAt) && !p.privacyData?.officeHold && p.status !== "rejected"} onChanged={() => window.location.reload()}/></More>
    </div>
  </article>;
}
/** Opens on demand, so the page stays short and nothing inside is loaded before it is wanted. */
function More({ title, children }: { title: string; children: React.ReactNode }) { const [open, setOpen] = useState(false); return <details onToggle={e => { if (e.currentTarget.open) setOpen(true); }}><summary>{title}<ChevronDown size={22} aria-hidden="true"/></summary><div style={{ padding: "4px 0 18px" }}>{open && children}</div></details>; }
function FeeLine({ fees }: { fees?: { member?: number; nonMember?: number } | null }) {
  if (!fees || typeof fees.member !== "number" || typeof fees.nonMember !== "number") return null;
  const say = (n: number, en: string, ur: string) => <li><b>{en} · {ur}</b><span>{n === 0 ? "Free for now · فی الحال مفت" : `PKR ${n.toLocaleString("en-PK")}`}</span></li>;
  return <ul className="fee-line">{say(fees.member, "Members", "ممبر")}{say(fees.nonMember, "Not members", "غیر ممبر")}</ul>;
}
function JoinBox({ free }: { free: boolean }) {
  return <div className="join-box"><span><b>Not a member yet? · ابھی ممبر نہیں؟</b><em>{free ? "For members this service is free for now, and the file opens at once. · ممبران کے لیے یہ سروس فی الحال مفت ہے۔" : "The file of a member opens at once. · ممبر کی فائل فوراً کھل جاتی ہے۔"}</em></span><Link to="/member/register" style={{ ...primaryLink, background: "#8a6118" }}><UserPlus size={19}/> Become a member · ممبر بنیں</Link></div>;
}
function Stat({ icon, title, value }: { icon: React.ReactNode; title: string; value: number }) { return <div style={{ background: "white", border: "1px solid #dbe5de", borderRadius: 14, padding: 16, display: "flex", gap: 12, alignItems: "center" }}><span style={{ color: "#a87c1f" }}>{icon}</span><span><strong style={{ display: "block", color: GREEN, fontSize: 26, lineHeight: 1.2 }}>{value}</strong><span style={{ color: "#3d4c44", fontSize: 16 }}>{title}</span></span></div>; }
const card: React.CSSProperties = { background: "white", border: "1px solid #dbe5de", borderRadius: 18, padding: 26, boxShadow: "0 10px 30px rgba(20,60,38,.08)", boxSizing: "border-box" };
const heading: React.CSSProperties = { color: GREEN, margin: "12px 0 8px", fontSize: 23, fontWeight: 700, lineHeight: 1.4 };
const body: React.CSSProperties = { color: "#2f3d35", fontSize: 17, lineHeight: 1.7 };
const primaryLink: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, background: GREEN, color: "white", borderRadius: 10, padding: "11px 18px", minHeight: 50, boxSizing: "border-box", textDecoration: "none", fontSize: 17, fontWeight: 700 };
const secondaryLink: React.CSSProperties = { ...primaryLink, background: "white", color: GREEN, border: `1px solid ${GREEN}` };
const CSS = `
.my-file a svg,.my-file summary svg{flex-shrink:0}.my-file em{display:block;font-style:normal;font-size:17px;line-height:1.8;font-weight:400}
.mat-gate{display:grid;grid-template-columns:1.1fr .9fr;gap:20px;align-items:start}
.how-list{list-style:none;margin:0 0 10px;padding:0}.how-list li{display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #e6ede8;font-size:18px;line-height:1.5;color:#1f2b24}.how-list svg{color:#a87c1f;flex-shrink:0;margin-top:3px}.how-list li>span{flex:1}
.fee-line{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:8px}.fee-line li{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#eef7f1;border-radius:10px;padding:11px 14px;font-size:17px;color:#1f2b24}.fee-line li+li{background:#f6f1e4}
.mat-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:20px}
.free-line,.wait-line,.join-box{display:flex;gap:14px;align-items:center;border-radius:14px;padding:14px 18px;margin:0 0 16px;font-size:18px;line-height:1.5}
.free-line{background:#e3f3e9;color:#123f29}.free-line svg{flex-shrink:0;color:#a87c1f}
.wait-line{background:#123f29;color:white;text-decoration:none}.wait-line>span{flex:1}.wait-line svg{flex-shrink:0;color:#f0d58d}
.join-box{background:#fff6de;border:1px solid #e3cf98;color:#3b3113;flex-wrap:wrap}.join-box>span{flex:1 1 260px}.mat-gate .join-box{margin:18px 0 0}
.file-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;box-sizing:border-box;text-align:start;background:white;border:1px solid #c4dccd;border-radius:14px;padding:12px 16px;min-height:66px;cursor:pointer;color:#17301f;font-family:inherit}.file-row b{display:block;font-size:19px;overflow-wrap:anywhere}.file-row small{font-size:15px;color:#3d4c44}.file-row:hover{background:#f1f7f3}.file-row:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}
.file-top{display:flex;gap:20px;align-items:center;padding:22px 20px 14px;background:linear-gradient(180deg,#f1f7f3,#fff)}
.file-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:0 20px 18px}
.file-tiles>*{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-height:98px;border-radius:14px;background:#123f29;color:white;text-decoration:none;font-size:17px;padding:8px;box-sizing:border-box}.file-tiles svg{color:#f0d58d}.file-tiles span[lang]{font-size:16px;color:#d5e5db}
.file-tiles>a:nth-child(n+3){background:#eef5f0;color:#123f29;border:1px solid #c4dccd}.file-tiles>a:nth-child(n+3) svg{color:#8a6118}.file-tiles>a:nth-child(n+3) span[lang]{color:#3d4c44}
.file-tiles>.off{background:#e8ecea;color:#4a5a51}.file-tiles>.off svg{color:#7d8c83}
.file-tiles a:hover{filter:brightness(1.08)}.file-tiles a:focus-visible,.wait-line:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}
.file-more{border-top:1px solid #dbe5de;padding:0 20px}.file-more>details{border-bottom:1px solid #e6ede8}.file-more>details:last-child{border-bottom:0}
.file-more>details>summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:54px;padding:6px 0;box-sizing:border-box;font-size:18px;font-weight:700;color:#1a4d2e}.file-more>details>summary::-webkit-details-marker{display:none}.file-more>details[open]>summary svg{transform:rotate(180deg)}
@media(max-width:820px){.mat-gate{grid-template-columns:1fr}.mat-stats{grid-template-columns:1fr}.file-tiles{grid-template-columns:1fr 1fr}}
@media(max-width:480px){.mat-stats{display:none}.file-top{gap:14px;padding:18px 14px 12px}.file-tiles,.file-more{padding-inline:14px}.join-box a{width:100%;justify-content:center}}
`;

const REPORTS:Record<string,string>={married_anjuman:"marriage through the Anjuman · انجمن کے ذریعے شادی",married_other:"marriage from another source · کسی اور ذریعے سے شادی",stop_searching:"you are no longer looking · تلاش بند"};
function ClosedFiles(){
  const [rows,setRows]=useState<any[]>([]);
  useEffect(()=>{let live=true;apiClient<{closed?:any[]}>("/matrimonial/mine").then(r=>{if(live)setRows(r.closed||[])}).catch(()=>{});return()=>{live=false}},[]);
  return <>{rows.map(r=><article key={r.id} style={{...card,padding:20,marginBottom:14}}><strong style={{color:GREEN,fontSize:17}}>{r.profileCode} · {r.name}</strong><p style={{...body,margin:"6px 0"}}>This file is closed. · یہ فائل بند ہے۔</p>{r.outcomeReport?.rating?<p style={body}>Your rating: <Stars value={r.outcomeReport.rating}/></p>:<OutcomeForm id={r.id} closed source={r.closure?.source} onSaved={()=>window.location.reload()}/>}</article>)}</>;
}
function ServiceBalance({id}:{id:string}){
  const [label,setLabel]=useState("Checking balance…");
  useEffect(()=>{
    let active=true;
    apiClient<{fee:number;paid:number;due:number}>("/matrimonial/service-quote?id="+encodeURIComponent(id))
      .then(x=>{if(active)setLabel("PKR "+x.fee+" · Received / وصول "+x.paid+" · Due / بقایا "+x.due)})
      .catch(()=>{if(active)setLabel("Contact Finance to confirm the balance.")});
    return ()=>{active=false};
  },[id]);
  return <p role="status" style={body}>{label}</p>
}
