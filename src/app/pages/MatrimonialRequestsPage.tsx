import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { CandidateAvatar } from "../components/matrimonial/CandidateAvatar";
import { ReportConcern } from "../components/matrimonial/CandidatePrivacyControls";
import {FamilyContact} from "./FamilyContact";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { focusOf, PhotoFrame } from "../components/matrimonial/PhotoFrame";
import { PhotoSwitch } from "../components/matrimonial/PhotoSwitch";
import { ArrowLeft, CheckCircle, Clock, Heart, Phone, ShieldCheck, UserRound, XCircle } from "lucide-react";
import { fetchMyMatchRequests, MatchRequestView, respondToMatchRequest } from "../lib/matrimonialStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

export function MatrimonialRequestsPage() {
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const [requests, setRequests] = useState<MatchRequestView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    if (!authenticated) return;
    setLoading(true); setError("");
    try { setRequests(await fetchMyMatchRequests()); }
    catch (e: any) {
      if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setAuthenticated(false); }
      else setError(e?.message || "Could not load your interest requests.");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [authenticated]);

  const respond = async (id: string, decision: "accept" | "decline") => {
    if (decision === "accept" && !confirm("کیا آپ یہ دلچسپی قبول کرتے ہیں؟ دونوں خاندان ایک دوسرے کی پوری پروفائل دیکھ سکیں گے۔ رشتے کا فیصلہ کرنے سے پہلے خود بھی تسلی کریں۔\n\nAccept this interest? Each family gets only the details both families allowed. Please check the other family yourself before you decide.")) return;
    if (decision === "decline" && !confirm("کیا آپ انکار کرتے ہیں؟ آپ کی کوئی ذاتی معلومات نہیں دی جائے گی۔\n\nDecline this interest? No private details will be shared.")) return;
    setBusyId(id); setError("");
    try { const saved=await respondToMatchRequest(id, decision) as {mailFailed?:boolean}; await load(); if(saved.mailFailed)setError("Decision recorded. Some email alerts failed."); }
    catch (e: any) { setError(e?.message || "Could not update this request."); }
    finally { setBusyId(null); }
  };

  if (!authenticated) return <div><PageHeader title="My Requests" subtitle="See who is interested, and answer" breadcrumb={["Home", "Matrimonial", "Requests"]}/><MatrimonialTabs/><section style={{ maxWidth: 520, margin: "48px auto", padding: "0 24px" }}><div style={card}><ShieldCheck size={32} color={GREEN}/><h2 style={heading}>Please sign in</h2><p style={muted}>Use the same email as in your form. Only you and the matrimonial office can see these requests.</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/></div></section></div>;

  const live = requests.filter(r => !r.past), past = requests.filter(r => r.past);
  const incoming = live.filter((r) => r.direction === "incoming");
  const outgoing = live.filter((r) => r.direction === "outgoing");
  return <div>
    <PageHeader title="My Requests" subtitle="See who is interested, and answer yes or no" breadcrumb={["Home", "Matrimonial", "Requests"]}/>
    <MatrimonialTabs/>
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "34px 20px 64px" }}>
      <Link to="/matrimonial" style={backLink}><ArrowLeft size={14}/> Matrimonial Dashboard</Link>

      <ol className="ask-steps" aria-label="How it works"><li><Heart size={22} aria-hidden="true"/><span><b>Request</b> · درخواست</span></li><li><CheckCircle size={22} aria-hidden="true"/><span><b>Yes or no</b> · ہاں یا نہیں</span></li><li><UserRound size={22} aria-hidden="true"/><span><b>Both profiles open</b> · دونوں پروفائل کھلیں</span></li></ol>
      <p style={{ margin: "0 0 18px", color: "#33463a", fontSize: 16, lineHeight: 1.7 }}>The request goes straight to the other family. The Anjuman is not in between. · درخواست سیدھی دوسری فیملی کو جاتی ہے۔ چھان بین خاندان خود کریں۔</p>
      {error && <div style={{ background: "#fee2e2", color: "#b91c1c", borderRadius: 8, padding: 11, marginBottom: 14, fontSize: 15 }}>{error}</div>}
      {loading ? <div style={{ padding: 35, color: "#3d4c44", textAlign:"center" }}>Loading private requests...</div> : <div className="request-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}><RequestColumn title={`Received · موصول (${incoming.length})`} requests={incoming} busyId={busyId} onRespond={respond} onChanged={load}/><RequestColumn title={`Sent · بھیجی گئی (${outgoing.length})`} requests={outgoing} busyId={busyId} onRespond={respond} onChanged={load}/></div>}
      {past.length > 0 && <History rows={past}/>}
      <ReportConcern/>
    </section>
    <style>{`@media(max-width:850px){.request-cols{grid-template-columns:1fr!important}}.request-cols button svg,.request-cols a svg{flex-shrink:0}.request-cols>div>div>div>svg{margin:0 auto}.ask-steps{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 10px;padding:0}.ask-steps li{display:flex;align-items:center;gap:10px;background:white;border:1px solid #cfdcd3;border-radius:12px;padding:12px;font-size:16px;color:#1f2b24}.ask-steps svg{color:#a87c1f;flex-shrink:0}@media(max-width:600px){.ask-steps li{flex-direction:column;text-align:center;padding:10px 5px;font-size:15px;gap:5px;line-height:1.45}}`}</style>
  </div>;
}

function RequestColumn({ title, requests, busyId, onRespond, onChanged }: { title:string; requests:MatchRequestView[]; busyId:string|null; onRespond:(id:string, decision:"accept"|"decline")=>void; onChanged:()=>void }) {
  return <div><h2 style={{ color: GREEN, fontSize: 21, fontWeight: 700, margin: "0 0 12px" }}>{title}</h2><div style={{ display: "grid", gap: 14 }}>{requests.map((r) => <RequestCard key={r.id} r={r} busy={busyId === r.id} onRespond={onRespond} onChanged={onChanged}/>)}{!requests.length && <div style={{ ...card, textAlign: "center", color: "#3d4c44", padding: 28 }}><Heart size={28} color={GOLD}/><p style={{ fontSize: 17 }}>No requests here yet.<br/>ابھی کوئی درخواست نہیں۔</p><Link to="/matrimonial#profiles" style={{...backLink,marginBottom:0,minHeight:44}}>See profiles · رشتے دیکھیں</Link></div>}</div></div>;
}
const onDay = (d?: string | null) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

function RequestCard({ r, busy, onRespond, onChanged }: { r:MatchRequestView; busy:boolean; onRespond:(id:string, decision:"accept"|"decline")=>void; onChanged:()=>void }) {
  const p = r.counterpart as any, status = statusMeta(r.status), accepted = r.status === "accepted", priv = (r as any).privateIntro, open = accepted && !priv && p.name;
  return <article style={{ ...card, padding: 18 }}>
    <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
      {open && p.photoUrl ? <PhotoFrame src={p.photoUrl} alt={p.name} width={92} focus={focusOf(p.photoFocus, p.photoUrl)}/> : <CandidateAvatar gender={p.gender} size={80} locked={!accepted}/>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ color: "#1f2b24", fontSize: 20, overflowWrap: "anywhere" }}><bdi>{open ? p.name : `${p.gender === "female" ? "Girl · لڑکی" : "Boy · لڑکا"}, ${p.age}`}</bdi></strong>
        <div style={{ color: "#3d4c44", fontSize: 16, lineHeight: 1.6 }}>{[open && `${p.age} years`, p.education, p.profession, p.city || p.province || p.country].filter(Boolean).join(" · ")}</div>
        <div style={{ color: "#3d4c44", fontSize: 15 }}>{p.profileCode}{r.mutualScore ? ` · Match ${r.mutualScore}%` : ""}</div>
      </div>
    </div>
    <div style={{ display: "inline-block", background: status.bg, color: status.color, borderRadius: 18, padding: "5px 13px", fontSize: 16, fontWeight: 700, marginTop: 12 }}>{status.label}</div>
    {r.requesterMessage && !/^Interested based on/.test(r.requesterMessage) && <p dir="auto" style={{ margin: "10px 0 0", background: "#f6f9f7", borderRadius: 9, padding: 11, fontSize: 16 }}>{r.requesterMessage}</p>}
    {r.direction === "incoming" && r.status === "awaiting_target" && <div style={{ marginTop: 12 }}>
      <p style={{ margin: "0 0 4px", fontSize: 17, lineHeight: 1.6, color: "#1f2b24" }}>This family is interested in your file. If you say yes, both families see each other's full profile. This does not settle the marriage.</p>
      <p lang="ur" dir="rtl" style={{ margin: "0 0 12px", fontSize: 18, lineHeight: 1.9, color: "#1f2b24" }}>یہ فیملی آپ کی فائل میں دلچسپی رکھتی ہے۔ ہاں کریں تو دونوں خاندان ایک دوسرے کی پوری پروفائل دیکھ سکیں گے۔ اس سے رشتہ پکا نہیں ہوتا۔</p>
      {(r as any).needsCheck && <p role="note" style={{ margin: "0 0 10px", fontSize: 16, lineHeight: 1.6, background: "#fff8e6", border: "1px solid #e0c476", borderRadius: 8, padding: 10, color: "#5c4300" }}>One of the two files waits for the office. You can say yes after it opens. · ایک فائل دفتر کی منظوری کے انتظار میں ہے۔</p>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><button type="button" disabled={busy || (r as any).needsCheck} style={{ ...acceptBtn, opacity: busy || (r as any).needsCheck ? .5 : 1 }} onClick={() => onRespond(r.id, "accept")}><CheckCircle size={19}/>Yes, open profiles · منظور</button><button type="button" disabled={busy} style={declineBtn} onClick={() => onRespond(r.id, "decline")}><XCircle size={19}/>No · نہیں</button></div></div>}
    {accepted && priv && <FamilyContact key={r.id} id={r.id}/>}
    {open && <div style={{ marginTop: 12 }}>
      <p style={{ margin: "0 0 10px", fontSize: 16, lineHeight: 1.7, color: "#166534", fontWeight: 700 }}>Both families opened each other's profile{onDay(r.openedAt || r.targetRespondedAt) && ` on ${onDay(r.openedAt || r.targetRespondedAt)}`}. · دونوں نے ایک دوسرے کی پروفائل کھولی۔</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Link to={"/matrimonial/requests/" + r.id} style={acceptBtn}><UserRound size={19}/>See full profile · پوری پروفائل</Link>{p.contact && <a href={"tel:" + String(p.contact).replace(/[^\d+]/g, "")} style={{ ...acceptBtn, background: "#0f766e" }}><Phone size={19}/><span dir="ltr">{p.contact}</span></a>}</div>
      <PhotoSwitch request={r} onChanged={onChanged}/>
    </div>}
    {accepted && (r as any).contactHeldForFee && <div role="status" style={{ marginTop: 10, color: "#5c4300", background: "#fff8e8", borderRadius: 8, padding: 10, fontSize: 16 }}>{(r as any).contactHeldForFee} Please contact the Matrimonial Help Desk to pay.</div>}
    {r.status === "pending_admin" && <p style={waiting}><Clock size={17} style={icon}/>This family has no account here. The office tells them about your request. · اس فیملی کا اکاؤنٹ نہیں۔ دفتر انہیں بتائے گا۔</p>}
    {r.direction === "outgoing" && r.status === "awaiting_target" && <p style={waiting}><Clock size={17} style={icon}/>Sent on {onDay(r.createdAt)}. Waiting for their answer. · بھیج دی گئی۔ جواب کا انتظار ہے۔</p>}
  </article>;
}
function History({ rows }: { rows: MatchRequestView[] }) {
  return <section style={{ ...card, padding: 18, marginTop: 22 }}><h2 style={{ color: GREEN, fontSize: 21, margin: "0 0 6px" }}>History · پرانا ریکارڈ</h2>
    <p style={{ fontSize: 16, color: "#3d4c44", margin: "0 0 8px" }}>These files are not open now. · یہ فائلیں اب کھلی نہیں ہیں۔</p>
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{rows.map(r => <li key={r.id} style={{ borderTop: "1px solid #e1e9e4", padding: "11px 0", fontSize: 16, lineHeight: 1.6 }}><strong>{r.counterpart.profileCode}</strong> · {r.direction === "incoming" ? "received · موصول" : "sent · بھیجی گئی"} {onDay(r.createdAt)}<br/>{r.openedAt ? `Both families opened each other's profile on ${onDay(r.openedAt)}. · دونوں نے پروفائل دیکھی۔` : statusMeta(r.status).label}</li>)}</ul></section>;
}
function statusMeta(status:string) { if(status==="accepted") return {label:"Both said yes · دونوں راضی",bg:"#dcfce7",color:"#166534"}; if(status==="awaiting_target") return {label:"Waiting for answer · جواب کا انتظار",bg:"#dbeafe",color:"#1d4ed8"}; if(status==="declined"||status==="rejected") return {label:status==="declined"?"Declined · انکار":"Closed by the office · دفتر نے بند کی",bg:"#fee2e2",color:"#b91c1c"}; if(status==="closed") return {label:"Closed · بند",bg:"#f3f4f6",color:"#4b5563"}; return {label:"With the office · دفتر میں",bg:"#fef9c3",color:"#854d0e"}; }
const card:React.CSSProperties={background:"white",border:"1px solid #e8e3da",borderRadius:13,padding:28,boxShadow:"0 4px 16px rgba(0,0,0,.04)"};
const heading:React.CSSProperties={color:GREEN,fontFamily:"'Playfair Display', serif",margin:"12px 0 8px"};
const muted:React.CSSProperties={color:"#3d4c44",fontSize: 15,lineHeight:1.7};
const backLink:React.CSSProperties={display:"inline-flex",alignItems:"center",gap:6,color:GREEN,textDecoration:"none",fontSize: 15,fontWeight:800,marginBottom:16};
const waiting:React.CSSProperties={margin:"12px 0 0",color:"#24506e",background:"#eef6ff",borderRadius:9,padding:11,fontSize:16,lineHeight:1.6};
const icon:React.CSSProperties={display:"inline-block",verticalAlign:"-3px",marginInlineEnd:6};
const acceptBtn:React.CSSProperties={textDecoration:"none",boxSizing:"border-box",flex:"1 1 130px",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,background:GREEN,color:"white",border:0,borderRadius:8,padding:"9px 14px",fontWeight:800,fontSize:17,minHeight:50,cursor:"pointer"};
const declineBtn:React.CSSProperties={...acceptBtn,background:"white",color:"#b91c1c",border:"1px solid #fecaca"};
