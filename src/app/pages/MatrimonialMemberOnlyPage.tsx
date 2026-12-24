import { ProfileQr } from "../components/matrimonial/ProfileQr";
import { PhotoControls } from "../components/matrimonial/CandidatePhotos";
import { MatrimonialTabs } from "../components/matrimonial/MatrimonialTabs";
import { OutcomeForm, Stars } from "../components/matrimonial/OutcomeForm";
import { CandidatePrivacyControls, ReportConcern } from "../components/matrimonial/CandidatePrivacyControls";
import {ProtectedSummaryActions} from "../components/admin/ProtectedSummaryActions";
import {apiClient} from "../lib/apiClient";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Heart, LockKeyhole, ShieldCheck, UserPlus, Users, Globe2, BadgeCheck, ArrowRight, LogIn } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { usePageText } from "../lib/siteContentStore";
import { PasswordlessSignIn } from "../components/PasswordlessSignIn";
import {LegacyConsentAcknowledgement} from "../components/admin/LegacyConsentEvidence";
import { fetchMyMatrimonialProfiles, fetchPublicMatrimonialStats, MatrimonialProfile, MatrimonialPublicStats, paymentLabel } from "../lib/matrimonialStore";

const GREEN = "#1a4d2e";
const GOLD = "#c8a04a";

export function MatrimonialMemberOnlyPage() {
  const t = usePageText("headings");
  const [authenticated, setAuthenticated] = useState(() => Boolean(localStorage.getItem("araian_member_token")));
  const [profiles, setProfiles] = useState<MatrimonialProfile[]>([]);
  const [stats, setStats] = useState<MatrimonialPublicStats>({ total: 0, pakistan: 0, overseas: 0, verified: 0, privacy: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const publicStats = await fetchPublicMatrimonialStats();
      setStats(publicStats);
      if (authenticated) {
        try { setProfiles(await fetchMyMatrimonialProfiles()); }
        catch (e: any) {
          if (e?.status === 401) { localStorage.removeItem("araian_member_token"); setAuthenticated(false); setProfiles([]); }
          else throw e;
        }
      }
    } catch (e: any) { setError(e?.message || "Matrimonial service could not be loaded."); }
    finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [authenticated]);

  return (
    <div>
      <PageHeader title={t.matrimonial_title} subtitle={t.matrimonial_subtitle} breadcrumb={["Home", "Matrimonial"]}/>
      <MatrimonialTabs/>
      <section style={{ maxWidth: 1120, margin: "0 auto", padding: "36px 20px 74px" }}>
        <div style={{ background: "#f0f7f3", border: "1px solid rgba(26,77,46,.15)", borderRadius: 14, padding: 18, display: "flex", gap: 12, marginBottom: 22 }}>
          <ShieldCheck size={22} color={GREEN} style={{ flexShrink: 0 }}/>
          <div><strong style={{ color: GREEN }}>Privacy by design</strong><p style={{ margin: "5px 0 0", color: "#56625a", fontSize: 15, lineHeight: 1.7 }}>No candidate name, photograph, phone number or private family detail is displayed publicly. Matching starts with anonymized profile codes and compatibility scores. Expanded details are released only through the consent workflow.</p></div>
        </div>

        <div className="mat-stats" style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 12, marginBottom: 26 }}>
          <Stat icon={<Users size={18}/>} title="Active Profiles" value={stats.total}/>
          <Stat icon={<Heart size={18}/>} title="Pakistan" value={stats.pakistan}/>
          <Stat icon={<Globe2 size={18}/>} title="Overseas" value={stats.overseas}/>
          <Stat icon={<BadgeCheck size={18}/>} title="Verified" value={stats.verified}/>
        </div>

        {error && <div style={{ background: "#fee2e2", color: "#b91c1c", borderRadius: 9, padding: 12, marginBottom: 18 }}>{error}</div>}

        {!authenticated ? (
          <div className="mat-gate" style={{ display: "grid", gridTemplateColumns: "1.05fr .95fr", gap: 24, alignItems: "stretch" }}>
            <div style={card}>
              <LockKeyhole size={34} color={GOLD}/>
              <h2 style={heading}>Verified sign-in before profile access</h2>
              <p style={body}>Pakistan-based and overseas applicants may use the service. A verified email account is required before creating a candidate profile or viewing anonymized matches. Anjuman membership can be linked where available, but it is not required simply to start a matrimonial application.</p>
              <div style={{ display: "grid", gap: 9, marginTop: 18 }}>
                <Step n="1" text="Verify email or Google account"/>
                <Step n="2" text="Fill the form for yourself or for your son, daughter, brother or sister"/>
                <Step n="3" text="Set layered partner preferences and privacy controls"/>
                <Step n="4" text="Receive compatibility scores and send interest without exposing contact details"/>
              </div>
            </div>
            <div style={card}><LogIn size={30} color={GREEN}/><h2 style={heading}>Sign in securely</h2><p style={body}>Use a verified email account. Your private profile remains separate from the public website.</p><PasswordlessSignIn onAuthenticated={() => setAuthenticated(true)} compact/></div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "center", flexWrap: "wrap", marginBottom: 18 }}>
              <div><h2 style={{ ...heading, margin: 0 }}>My Candidate Profiles</h2><p style={{ ...body, margin: "5px 0 0" }}>See your files and their status. The Anjuman only connects families. Please check the other family yourself before you decide.</p></div>
              <Link to="/matrimonial/new" style={primaryLink}><UserPlus size={15}/> Create Candidate Profile</Link><Link to="/rishtas" style={secondaryLink}>See rishta profiles · رشتے دیکھیں</Link>
            </div>

            <ClosedFiles/>
            {loading ? <div style={{ padding: 36, textAlign: "center", color: "#3d4c44" }}>Loading candidate records...</div> : profiles.length ? (
              <div style={{ display: "grid", gap: 14 }}>
                {profiles.map((p) => <article key={p.id} style={{ ...card, padding: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
                    <div><div style={{ color: GREEN, fontWeight: 900, fontSize: 14 }}>{p.profileCode}</div><h3 style={{ margin: "4px 0 3px", color: "#26382d" }}>{p.name || "Candidate"}</h3><div style={{ color: "#3d4c44", fontSize: 15, textTransform: "capitalize" }}>{p.relationToCandidate || "Self"} · {p.gender} · {p.age} years · {p.city}{p.country && p.country !== "Pakistan" ? `, ${p.country}` : ""}</div></div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><Badge text={p.status==="approved"?"Verified":p.status==="rejected"?"Not accepted":p.showOnPortal?"Open · not verified yet":"Hidden"}/><Badge text={`Profile ${p.profileCompleteness || 0}%`}/><Badge text={paymentLabel(p)}/></div>
                  </div>
                  <div style={{background:"#f6f8f6",padding:12,borderRadius:8,marginTop:12}}><strong style={{color:GREEN}}>Application status</strong><p style={{...body,margin:"6px 0 0"}}>{p.status==="approved"?"Verified by the office. · دفتر نے تصدیق کر دی ہے۔":p.status==="rejected"?"The office did not accept this file. Please contact the office.":(p.showOnPortal?"Your small profile is open now, without name, photo or number. It says “not verified yet”. ":"Your profile is hidden now. ")+(!p.photoUrl||!p.profileData?.cnicFrontUrl||!p.profileData?.cnicBackUrl?"To get “Verified”, press Edit Profile and add a photo and both sides of the CNIC.":"The office will check your CNIC and photo.")}</p><p style={{...body,margin:"6px 0 0"}}>If an older office record is missing from this account, contact the office for verified reconciliation. Do not create a duplicate application.</p></div>
                  <ServiceBalance id={p.id}/>
                  <ProtectedSummaryActions endpoint={"/matrimonial/mine/"+encodeURIComponent(p.id)+"/submission-summary"}/>
                  {p.profileData?.legalAssistanceRequested===true&&<ReferralChoice id={p.id}/>}
                  {p.profileData?.outcomeReport?<p role="status" style={{...body,background:"#fff8e6",padding:12,borderRadius:8}}>You told us: <strong>{REPORTS[p.profileData.outcomeReport.result]}</strong>. The office will confirm and close this file.</p>:<OutcomeForm id={p.id} onSaved={()=>window.location.reload()}/>}
                  <PhotoControls profile={p}/>
                  {p.profileCode&&<div style={{display:"flex",gap:14,alignItems:"center",flexWrap:"wrap",marginTop:12,border:"1px solid #c9d8ce",borderRadius:10,padding:12}}><ProfileQr url={"https://anjumanearaian.org/rishta/"+p.profileCode} code={p.profileCode} size={110}/><div style={{flex:"1 1 180px"}}><strong style={{color:GREEN,fontSize:17}}>Your QR code · آپ کا کیو آر کوڈ</strong>{p.showOnPortal&&p.privacyData?.shareGroup===true?<><p style={{...body,margin:"4px 0 8px"}}>Scanning it opens your card. · اسکین کرنے پر آپ کا کارڈ کھلتا ہے۔</p><Link to={"/rishta/"+p.profileCode} style={secondaryLink}>Open my card · میرا کارڈ</Link></>:<p style={{...body,margin:"4px 0 0"}}>It works when your profile is shown and you allow sharing. · پروفائل کھلا ہو اور آپ کی اجازت ہو تو کام کرے گا۔</p>}</div></div>}
                  <CandidatePrivacyControls id={p.id} visible={Boolean(p.showOnPortal)} canResume={Boolean(p.privacyData?.pausedAt)&&!p.privacyData?.officeHold&&p.status!=="rejected"} onChanged={()=>window.location.reload()}/>
                  <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 16 }}>
                    <Link to={`/matrimonial/new?profileId=${encodeURIComponent(p.id)}`} style={secondaryLink}>Edit Profile</Link>
                    {p.status !== "rejected" && p.showOnPortal ? <Link to={`/matrimonial/matches?profileId=${encodeURIComponent(p.id)}`} style={primaryLink}>View Matches <ArrowRight size={14}/></Link> : <span style={{ ...secondaryLink, opacity: .7, cursor: "default" }}>Matches are off while the profile is hidden</span>}
                    <Link to="/matrimonial/requests" style={secondaryLink}>Interests & Requests</Link>
                  </div>
                </article>)}
              </div>
            ) : (
              <div style={{ ...card, textAlign: "center", padding: 34 }}><Heart size={32} color={GOLD}/><h3 style={{ color: GREEN, marginBottom: 7 }}>No candidate profile yet</h3><p style={body}>Fill the form. Your small profile opens at once, without name, photo or number.</p><Link to="/matrimonial/new" style={primaryLink}><UserPlus size={15}/> Start Profile</Link></div>
            )}
            <LegacyConsentAcknowledgement/>
            <ReportConcern/>
          </>
        )}
      </section>
      <style>{`@media(max-width:820px){.mat-stats{grid-template-columns:repeat(2,1fr)!important}.mat-gate{grid-template-columns:1fr!important}}`}</style>
    </div>
  );
}

function Stat({ icon, title, value }: { icon: React.ReactNode; title: string; value: number }) { return <div style={{ background: "white", border: "1px solid #ebe5dc", borderRadius: 12, padding: 15, boxShadow: "0 2px 10px rgba(0,0,0,.035)" }}><div style={{ color: GOLD }}>{icon}</div><div style={{ color: "#3d4c44", fontSize: 15, marginTop: 7 }}>{title}</div><strong style={{ display: "block", color: GREEN, fontSize: 26, marginTop: 2 }}>{value}</strong></div>; }
function Step({ n, text }: { n: string; text: string }) { return <div style={{ display: "flex", gap: 9, alignItems: "center", color: "#4b5563", fontSize: 15 }}><span style={{ width: 23, height: 23, borderRadius: "50%", display: "grid", placeItems: "center", background: "#eef5f0", color: GREEN, fontWeight: 900, fontSize: 15 }}>{n}</span>{text}</div>; }
function Badge({ text }: { text: string }) { return <span style={{ background: "#f4f5f4", color: "#4b5563", borderRadius: 20, padding: "5px 9px", fontSize: 15, fontWeight: 800, textTransform: "capitalize" }}>{text.replace(/_/g, " ")}</span>; }
const card: React.CSSProperties = { background: "white", border: "1px solid #ebe5dc", borderRadius: 15, padding: 28, boxShadow: "0 6px 25px rgba(0,0,0,.055)" };
const heading: React.CSSProperties = { color: GREEN, fontFamily: "'Playfair Display', serif", margin: "12px 0 8px", fontSize: 22 };
const body: React.CSSProperties = { color: "#3d4c44", fontSize: 15, lineHeight: 1.75 };
const primaryLink: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: GREEN, color: "white", borderRadius: 8, padding: "10px 14px", textDecoration: "none", fontSize: 15, fontWeight: 800 };
const secondaryLink: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, background: "white", color: GREEN, border: "1px solid #d4ded7", borderRadius: 8, padding: "9px 13px", textDecoration: "none", fontSize: 15, fontWeight: 800 };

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
      .then(x=>{if(active)setLabel("PKR "+x.fee+" · Verified / وصول "+x.paid+" · Due / بقایا "+x.due)})
      .catch(()=>{if(active)setLabel("Contact Finance to confirm the balance.")});
    return ()=>{active=false};
  },[id]);
  return <p role="status">{label}</p>
}
function ReferralChoice({id}:{id:string}){
  const [options,show]=useState<{id:string;name:string;version:string}[]|null>(null);
  const [msg,report]=useState("");
  const [choice,pick]=useState("");
  const [busy,setBusy]=useState(false);
  async function save(revoke:boolean){
    const lawyer=options?.find(o=>o.id===choice);
    if(!revoke&&(!lawyer||!window.confirm("Allow the office to share only your contact number with "+lawyer.name+"? Professional fees are separate. No profile or document will be sent.")))return;
    setBusy(true);
    try{
      const body=revoke?{action:"revoke",id}:{action:"allow",id,entry:lawyer?.id,version:lawyer?.version,separateFees:true,contactOnly:true};
      await apiClient("/matrimonial/referral-choice",{method:"POST",body:JSON.stringify(body)});
      report(revoke?"Permission withdrawn.":"Permission recorded. The office will review your request. No information was automatically sent.");
    }catch{report("Unable to save. Check the request and reload the directory.")}
    finally{setBusy(false)}
  }
  return <details onToggle={e=>{if(e.currentTarget.open)apiClient<NonNullable<typeof options>>("/matrimonial/referral-options").then(show).catch(()=>report("Directory unavailable."))}}>
    <summary>Legal support · قانونی معاونت</summary>
    <p dir="rtl">وکیل کی فیس الگ ہے۔ الگ اجازت پر صرف رابطہ نمبر دیا جا سکتا ہے۔</p>
    {options?.length===0?<p>No verified lawyer is currently listed. Contact the office.</p>:<select aria-label="Verified lawyer" value={choice} onChange={e=>pick(e.target.value)}><option value="">Select a verified lawyer</option>{options?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>}
    <button type="button" disabled={busy||!choice} onClick={()=>save(false)}>Allow contact only</button>
    <button type="button" disabled={busy} onClick={()=>save(true)}>Withdraw permission</button>
    <p role="status">{msg}</p>
  </details>
}
