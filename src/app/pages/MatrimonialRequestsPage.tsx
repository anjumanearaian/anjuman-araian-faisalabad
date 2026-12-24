import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { CandidateAvatar } from "../components/matrimonial/CandidateAvatar";
import { ReportConcern } from "../components/matrimonial/CandidatePrivacyControls";
import {FamilyContact} from "./FamilyContact";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "../components/PageHeader";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import { SecureMatrimonialImage } from "../components/SecureMatrimonialImage";
import { ScoreRing } from "../components/matrimonial/MatrimonialSmartFields";
import { CheckCircle, Clock, Heart, ShieldCheck, XCircle, ArrowLeft, Phone, BadgeCheck, Image as ImageIcon, Send, Eye, MessageCircleMore } from "lucide-react";
import { fetchMyMatchRequests, MatchRequestView, respondToMatchRequest } from "../lib/matrimonialStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";
const BLUE = "#2563eb";
const TEAL = "#0f766e";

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
    if (decision === "accept" && !confirm("کیا آپ یہ دلچسپی قبول کرتے ہیں؟ دونوں خاندانوں کو صرف وہ معلومات ملیں گی جن کی دونوں نے اجازت دی ہے۔ رشتے کا فیصلہ کرنے سے پہلے خود بھی تسلی کریں۔\n\nAccept this interest? Each family gets only the details both families allowed. Please check the other family yourself before you decide.")) return;
    if (decision === "decline" && !confirm("کیا آپ انکار کرتے ہیں؟ آپ کی کوئی ذاتی معلومات نہیں دی جائے گی۔\n\nDecline this interest? No private details will be shared.")) return;
    setBusyId(id); setError("");
    try { const saved=await respondToMatchRequest(id, decision) as {mailFailed?:boolean}; await load(); if(saved.mailFailed)setError("Decision recorded. Some email alerts failed."); }
    catch (e: any) { setError(e?.message || "Could not update this request."); }
    finally { setBusyId(null); }
  };

  if (!authenticated) return <div><PageHeader title="Matrimonial Interests" subtitle="Private, consent-based introductions" breadcrumb={["Home", "Matrimonial", "Interests"]}/><MatrimonialTabs/><section style={{ maxWidth: 520, margin: "48px auto", padding: "0 24px" }}><div style={card}><ShieldCheck size={32} color={GREEN}/><h2 style={heading}>Verify your account</h2><p style={muted}>Use the same verified email used for your candidate profile. Requests and released details are visible only to the relevant account and authorized matrimonial managers.</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/></div></section></div>;

  const incoming = requests.filter((r) => r.direction === "incoming");
  const outgoing = requests.filter((r) => r.direction === "outgoing");
  const flow=[
    {icon:<Send size={18}/>,title:"Interest Sent",text:"Anonymous request",color:BLUE},
    {icon:<Eye size={18}/>,title:"Safe Review",text:"Basics + match %",color:TEAL},
    {icon:<CheckCircle size={18}/>,title:"Consent",text:"Accept / decline",color:GOLD},
    {icon:<MessageCircleMore size={18}/>,title:"Connect",text:"Permitted details",color:GREEN},
  ];

  return <div>
    <PageHeader title="Matrimonial Interests" subtitle="Review requests, give consent and connect only when both sides agree" breadcrumb={["Home", "Matrimonial", "Interests"]}/>
    <MatrimonialTabs/>
    <section style={{ maxWidth: 1100, margin: "0 auto", padding: "34px 20px 64px" }}>
      <Link to="/matrimonial" style={backLink}><ArrowLeft size={14}/> Matrimonial Dashboard</Link>

      <div className="interest-flow" style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:9,marginBottom:18}}>{flow.map(x=><div key={x.title} style={{background:"white",border:"1px solid #e5e8e5",borderTop:`4px solid ${x.color}`,borderRadius:11,padding:12,display:"flex",gap:9,alignItems:"center"}}><span style={{display:"grid",placeItems:"center",width:35,height:35,borderRadius:9,background:`${x.color}12`,color:x.color,flexShrink:0}}>{x.icon}</span><div><strong style={{display:"block",color:"#33463a",fontSize: 15}}>{x.title}</strong><span style={{color:"#7a847e",fontSize: 15}}>{x.text}</span></div></div>)}</div>

      <div style={{ background: "#f0f7f3", border: "1px solid rgba(26,77,46,.15)", borderRadius: 11, padding: 14, display: "flex", gap: 9, marginBottom: 20 }}><ShieldCheck size={19} color={GREEN}/><div><p lang="ur" dir="rtl" style={{ margin: 0, color: "#1f2b24", fontSize: 18, lineHeight: 1.9 }}>پہلے صرف بنیادی معلومات نظر آتی ہیں۔ نام، نمبر اور تصویر دونوں کی رضامندی کے بعد کھلتے ہیں۔ انجمن صرف رابطہ کرواتی ہے، چھان بین خاندان خود کریں۔</p><p style={{ margin: "4px 0 0", color: "#33463a", fontSize: 16, lineHeight: 1.6 }}>Only basic details show first. Name, number and photo open after both families agree. The Anjuman only connects families.</p></div></div>
      {error && <div style={{ background: "#fee2e2", color: "#b91c1c", borderRadius: 8, padding: 11, marginBottom: 14, fontSize: 15 }}>{error}</div>}
      {loading ? <div style={{ padding: 35, color: "#3d4c44", textAlign:"center" }}>Loading private requests...</div> : <div className="request-cols" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}><RequestColumn title={`Received · موصول (${incoming.length})`} requests={incoming} busyId={busyId} onRespond={respond}/><RequestColumn title={`Sent · بھیجی گئی (${outgoing.length})`} requests={outgoing} busyId={busyId} onRespond={respond}/></div>}
      <ReportConcern/>
    </section>
    <style>{`@media(max-width:850px){.request-cols{grid-template-columns:1fr!important}.interest-flow{grid-template-columns:1fr 1fr!important}}@media(max-width:480px){.interest-flow{display:none!important}.request-head{grid-template-columns:72px 1fr!important}.request-head>div{grid-column:1/-1}}`}</style>
  </div>;
}

function RequestColumn({ title, requests, busyId, onRespond }: { title:string; requests:MatchRequestView[]; busyId:string|null; onRespond:(id:string, decision:"accept"|"decline")=>void }) {
  return <div><h3 style={{ color: GREEN, fontFamily: "'Playfair Display', serif", fontSize: 20, margin: "0 0 12px" }}>{title}</h3><div style={{ display: "grid", gap: 12 }}>{requests.map((r) => <RequestCard key={r.id} r={r} busy={busyId === r.id} onRespond={onRespond}/>)}{!requests.length && <div style={{ ...card, textAlign: "center", color: "#3d4c44", padding: 30 }}><Heart size={28} color={GOLD}/><p style={{ fontSize: 16 }}>No requests here yet.<br/>ابھی کوئی درخواست نہیں۔</p><Link to="/matrimonial/matches" style={{...backLink,marginBottom:0,minHeight:44}}>See matches · میچ دیکھیں</Link></div>}</div></div>;
}

function RequestCard({ r, busy, onRespond }: { r:MatchRequestView; busy:boolean; onRespond:(id:string, decision:"accept"|"decline")=>void }) {
  const p = r.counterpart;
  const status = statusMeta(r.status);
  const accepted = r.status === "accepted";
  return <article style={{ ...card, padding: 17, background:"linear-gradient(145deg,#fff,#fbfcfb)" }}>
    <div style={{display:"grid",gridTemplateColumns:"72px 72px minmax(0,1fr)",gap:12,alignItems:"center"}} className="request-head"><CandidateAvatar gender={p.gender} size={68} locked={!accepted}/><ScoreRing value={Number(r.mutualScore||0)} size={68}/><div><div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start", flexWrap:"wrap" }}><div><strong style={{ color: GREEN, fontSize: 14 }}>{p.profileCode}</strong><div style={{ color: "#6f7b73", fontSize: 15, marginTop: 3, textTransform: "capitalize" }}>{p.gender} · {p.age} years · {p.city || p.province || p.country}</div></div><span style={{ background: status.bg, color: status.color, borderRadius: 18, padding: "5px 8px", fontSize: 15, fontWeight: 800 }}>{status.label}</span></div><div style={{color:"#748078",fontSize: 15,marginTop:7}}>Data confidence <b>{r.scoreConfidence || 0}%</b></div></div></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, marginTop: 12 }}><Fact label="Education" value={p.education}/><Fact label="Profession" value={p.profession}/></div>
    {r.requesterMessage && <div style={{ marginTop: 9, background: "#f8fafc", borderRadius: 7, padding: 9, color: "#555", fontSize: 15 }}><strong>Interest note:</strong> {r.requesterMessage}</div>}

    {r.direction === "incoming" && r.status === "awaiting_target" && <div style={{marginTop:12,border:"1px solid #dbeafe",background:"#eff6ff",borderRadius:9,padding:10}}><strong style={{color:"#1d4ed8",fontSize:17}}>Your decision · آپ کا فیصلہ</strong><p lang="ur" dir="rtl" style={{margin:"6px 0",fontSize:18,lineHeight:1.9,color:"#1f2b24"}}>ایک فیملی نے آپ کی فائل میں دلچسپی ظاہر کی ہے۔ قبول کرنے پر دونوں خاندانوں کو نام، نمبر اور تصویر ملے گی، مگر صرف وہی جس کی دونوں نے اجازت دی ہو۔ اس کا مطلب رشتہ پکا کرنا نہیں ہے۔</p><p style={{margin:"4px 0 10px",fontSize:16,lineHeight:1.6,color:"#33463a"}}>A family is interested in your file. If you accept, both families get the name, number and photo, but only what both allowed. This does not settle the marriage.</p>{(r as any).needsCheck&&<p role="note" style={{margin:"0 0 10px",fontSize:16,lineHeight:1.6,background:"#fff8e6",border:"1px solid #e0c476",borderRadius:8,padding:10,color:"#5c4300"}}>One of the two profiles is not verified yet. You can accept after the office has checked both. · منظوری سے پہلے دفتر دونوں پروفائل کی تصدیق کرے گا۔</p>}<div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}><button disabled={busy} onClick={() => onRespond(r.id,"accept")} style={acceptBtn}><CheckCircle size={18}/>Accept · قبول ہے</button><button disabled={busy} onClick={() => onRespond(r.id,"decline")} style={declineBtn}><XCircle size={18}/>Decline · انکار</button></div></div>}

    {accepted && (r as MatchRequestView & {privateIntro?:boolean}).privateIntro ? <FamilyContact key={r.id} id={r.id}/> : accepted && <div style={{ marginTop: 12, background: "#dcfce7", border: "1px solid #bbf7d0", borderRadius: 9, padding: 11, color: "#166534", fontSize: 15, lineHeight: 1.6 }}><div style={{ fontWeight: 900, fontSize: 15 }}><CheckCircle size={13} style={{ verticalAlign: "-2px", marginRight: 4 }}/>Introduction accepted · دونوں راضی ہیں</div><div lang="ur" dir="rtl" style={{marginTop:4,fontSize:17,lineHeight:1.9}}>اب دونوں خاندان آپس میں بات کر سکتے ہیں۔ فیصلے سے پہلے خود تسلی کریں۔</div><div style={{marginTop:4}}>Both families now see only the details both allowed.</div>{p.name && <div style={{marginTop:5}}><strong>Name · نام:</strong> {p.name}</div>}{p.contact && <div><Phone size={11} style={{ verticalAlign: "-2px", marginRight: 4 }}/><strong>Contact · نمبر:</strong> <a dir="ltr" href={"tel:"+String(p.contact).replace(/[^\d+]/g,"")} style={{color:"#166534",fontWeight:800,display:"inline-block",padding:"8px 0"}}>{p.contact}</a></div>}{((p as any).references||[]).length>0&&<div style={{marginTop:9}}><strong>References to check for yourself · خود تسلی کے لیے حوالہ جات</strong>{(p as any).references.map((x:any,i:number)=><div key={i} style={{padding:"4px 0"}}>{[x.name,x.profession,x.city].filter(Boolean).join(" · ")} · <a dir="ltr" href={"tel:"+String(x.phone).replace(/[^\d+]/g,"")} style={{color:"#166534",fontWeight:800,display:"inline-block",padding:"6px 0"}}>{x.phone}</a></div>)}</div>}{p.photoUrl && <div style={{ marginTop: 7 }}><ImageIcon size={11} style={{ verticalAlign: "-2px", marginRight: 4 }}/>Photos the family allowed · خاندان کی اجازت سے<div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 8 }}><SecureMatrimonialImage src={p.photoUrl} alt="Consented candidate" style={{ width: 110, height: 130, objectFit: "cover", borderRadius: 9 }}/>{((p as any).gallery||[]).map((u:string)=><SecureMatrimonialImage key={u} src={u} alt="Consented candidate" style={{ width: 110, height: 130, objectFit: "cover", borderRadius: 9 }}/>)}</div></div>}</div>}

    {accepted && (r as any).contactHeldForFee && <div role="status" style={{ marginTop: 10, color: "#8a6118", background: "#fff8e8", borderRadius: 8, padding: 10, fontSize: 14 }}>{(r as any).contactHeldForFee} Please contact the Matrimonial Help Desk to pay.</div>}
    {r.status === "pending_admin" && <div style={{ marginTop: 10, color: "#8a6118", background:"#fff8e8",borderRadius:8,padding:9,fontSize: 15 }}><Clock size={11} style={{ verticalAlign: "-2px", marginRight: 4 }}/>The office is checking this interest first. · پہلے دفتر یہ دلچسپی دیکھ رہا ہے۔</div>}
    {r.direction==="outgoing"&&r.status==="awaiting_target"&&<div style={{marginTop:10,color:"#315f7d",background:"#eef6ff",borderRadius:8,padding:9,fontSize: 15}}><Clock size={11} style={{verticalAlign:"-2px",marginRight:4}}/>Sent. Waiting for the other family. · بھیج دی گئی۔ دوسری فیملی کے جواب کا انتظار ہے۔</div>}
  </article>;
}
function Fact({ label, value }: { label:string; value?:string }) { return <div style={{ background: "#faf9f6", borderRadius: 7, padding: 8 }}><div style={{ color: "#929a95", fontSize: 15, fontWeight: 800, textTransform: "uppercase" }}>{label}</div><div style={{ color: "#455249", fontSize: 15, marginTop: 2 }}>{value || "Not specified"}</div></div>; }
function statusMeta(status:string) { if(status==="accepted") return {label:"Accepted · قبول",bg:"#dcfce7",color:"#166534"}; if(status==="awaiting_target") return {label:"Waiting for answer · جواب کا انتظار",bg:"#dbeafe",color:"#1d4ed8"}; if(status==="declined"||status==="rejected") return {label:status==="declined"?"Declined · انکار":"Not approved · منظور نہیں",bg:"#fee2e2",color:"#b91c1c"}; if(status==="closed") return {label:"Closed · بند",bg:"#f3f4f6",color:"#4b5563"}; return {label:"Office check · دفتر میں",bg:"#fef9c3",color:"#854d0e"}; }
const card:React.CSSProperties={background:"white",border:"1px solid #e8e3da",borderRadius:13,padding:28,boxShadow:"0 4px 16px rgba(0,0,0,.04)"};
const heading:React.CSSProperties={color:GREEN,fontFamily:"'Playfair Display', serif",margin:"12px 0 8px"};
const muted:React.CSSProperties={color:"#3d4c44",fontSize: 15,lineHeight:1.7};
const backLink:React.CSSProperties={display:"inline-flex",alignItems:"center",gap:6,color:GREEN,textDecoration:"none",fontSize: 15,fontWeight:800,marginBottom:16};
const acceptBtn:React.CSSProperties={flex:"1 1 130px",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,background:GREEN,color:"white",border:0,borderRadius:8,padding:"9px 8px",fontWeight:800,fontSize:17,minHeight:50,cursor:"pointer"};
const declineBtn:React.CSSProperties={...acceptBtn,background:"white",color:"#b91c1c",border:"1px solid #fecaca"};
