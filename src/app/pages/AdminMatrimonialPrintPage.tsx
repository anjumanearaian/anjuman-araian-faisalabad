type Review={version?:string;outcome:string;nextStep:string;createdAt:string;nextDate:string|null;evidence:string;minutes?:{officerRole?:string;channel?:string;summary?:string;decision?:string;followUp?:string}|null};
import {apiClient} from "../lib/apiClient";
import {OfficePdfExport} from "../components/admin/OfficePdfExport";
import {FamilySummary} from "./FamilySummary";
import {ProtectedSummaryActions} from "../components/admin/ProtectedSummaryActions";
import {CasePhotos} from "../components/admin/CasePhotos";
import {mergedChoices} from "../lib/matrimonialWork";
import {SecureMatrimonialImage} from "../components/SecureMatrimonialImage";
type Evidence={id:string;kind:string;mime:string};
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { ArrowLeft, BadgeCheck, CheckSquare2, FileSignature, Printer, ShieldCheck } from "lucide-react";
import { useAdmin } from "../context/AdminContext";
import { MatrimonialProfile, MatrimonialReference, paymentLabel } from "../lib/matrimonialStore";
import { BEHAVIOR_QUESTIONS } from "../lib/matrimonialCompatibility";

const GREEN="#1a4d2e", GOLD="#c8a04a";

export function AdminMatrimonialPrintPage(){
  const {isAdmin,role}=useAdmin();
  const allowed=["admin","super_admin","welfare_manager","matrimonial_manager"].includes(String(role||""));
  const {id}=useParams();
  const [profile,setProfile]=useState<MatrimonialProfile|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [reviews,setReviews]=useState<Review[]>([]);
  const [files,setFiles]=useState<Evidence[]>([]);
  const [notice,setNotice]=useState("");
  const [kind,setKind]=useState("cnic-front");
  const [saving,setSaving]=useState(false);
  const [printMode,setPrintMode]=useState<"declaration"|"full">("declaration");
  const [showShare,setShowShare]=useState(false);
  useEffect(()=>{setPrintMode("declaration");setShowShare(false)},[id]);
  const endpoint="/matrimonial/"+id+"/office";
  useEffect(()=>{
    if(!isAdmin||!allowed||!id)return;
    let live=true;
    setLoading(true);setProfile(null);setFiles([]);setReviews([]);setNotice("");setError("");
    apiClient<{profile:MatrimonialProfile;files:Evidence[];reviews:Review[]}>(endpoint,{cache:"no-store"})
      .then(r=>{if(live){setProfile(r.profile);setFiles(r.files);setReviews(r.reviews||[]);}})
      .catch(()=>{if(live)setError("Office file unavailable. Check your access and office database setup.")})
      .finally(()=>{if(live)setLoading(false)});
    return ()=>{live=false};
  },[id,isAdmin,allowed,endpoint]);
  async function attach(file:File){
    if(!confirm("Confirm permission to retain this private document in the office record."))return;
    const body=new FormData();body.append("kind",kind);body.append("file",file);
    setSaving(true);
    try{const result=await apiClient<Evidence>(endpoint,{method:"POST",body});setFiles(old=>[result,...old]);setNotice("Private document saved.");}
    catch{setNotice("Upload failed. Use a JPEG, PNG, WebP or PDF up to 4 MB.");}
    finally{setSaving(false)}
  }
  async function download(f:Evidence){
    if(!confirm("Download a confidential file to this device? Use an authorised secure device only."))return;
    try{
      const token=sessionStorage.getItem("araian_admin_token");
      if(!token)throw Error();
      const r=await fetch("/api/__proxy__matrimonial__"+encodeURIComponent(String(id))+"__office__"+encodeURIComponent(f.id),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      if(!r.ok||r.headers.get("content-type")?.split(";")[0]!==f.mime)throw Error();
      const a=document.createElement("a");a.href=URL.createObjectURL(await r.blob());a.download=f.kind+"."+f.mime.split("/")[1];a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    }catch{setNotice("Unable to access private document.")}
  }
  if(!isAdmin||!allowed)return <Navigate to="/admin" replace/>;
  if(loading)return <div style={{padding:60,textAlign:"center"}}>Loading official form...</div>;
  if(error||!profile)return <div style={{padding:50,color:"#b91c1c"}}>{error||"Profile not found."}</div>;
  const d=profile.profileData||{}, pref=profile.preferenceData||{}, privacy=profile.privacyData||{}, behavior=d.behavior||{};
  const references=(Array.isArray(d.references)?d.references:[]) as MatrimonialReference[];
  const timeline=d.marriageTimeline||formatTimeline(d.marriageTimelineValue,d.marriageTimelineUnit,d.marriageTimelineFlexibility);
  return <div className={"mat-office-print "+(printMode==="declaration"?"declaration-only":"full-packet")} style={{background:"#eee",minHeight:"100vh",padding:"20px",fontSize:16,lineHeight:1.65,fontFamily:'"Noto Naskh Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif'}}>
    <div className="print-actions" style={{maxWidth:900,margin:"0 auto 14px",display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
      <Link to="/admin/matrimonial" style={btn}><ArrowLeft size={16}/>Control Center</Link>
      <button type="button" aria-pressed={printMode==="declaration"} onClick={()=>setPrintMode("declaration")} style={printMode==="declaration"?primary:btn}>Declaration only</button>
      <button type="button" aria-pressed={printMode==="full"} onClick={()=>setPrintMode("full")} style={printMode==="full"?primary:btn}>Full confidential file</button>
      <button type="button" onClick={async()=>{await document.fonts.ready;window.print()}} style={primary}><Printer size={16}/>{printMode==="declaration"?"Print declaration / Save PDF":"Print full file / Save PDF"}</button>
      <button type="button" aria-expanded={showShare} onClick={()=>setShowShare(v=>!v)} style={btn}>WhatsApp / Share summary</button>
    </div>
    {id&&showShare&&<div className="print-actions" style={{maxWidth:900,margin:"0 auto 14px"}}><FamilySummary key={id} id={id} initialChannel="group"/></div>}
    {id&&<details className="print-actions" style={{maxWidth:900,margin:"0 auto 14px",background:"white",padding:14,borderRadius:8}}><summary style={{color:GREEN,fontWeight:700,cursor:"pointer"}}>Private saved application PDF · دفتری خلاصہ</summary><ProtectedSummaryActions key={id+profile.updatedAt} endpoint={"/matrimonial/"+encodeURIComponent(id)+"/submission-summary"} allowShare={false}/></details>}
    <div className="print-actions" style={{maxWidth:900,margin:"0 auto 14px"}}><CasePhotos profile={profile}/></div>
    {printMode==="full"&&<>
    <div className="print-actions" style={{maxWidth:900,margin:"10px auto",background:"white",padding:16}}>
      <b>Restricted office attachments</b> · Copies are excluded from print and email.
      <div><select aria-label="Document category" value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="cnic-front">CNIC front</option><option value="cnic-back">CNIC back</option><option value="supporting">Supporting document</option>
      </select> <input type="file" aria-label="Attach office evidence" disabled={saving} accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const f=e.target.files?.[0];if(f)void attach(f);e.target.value=""}}/></div>
      {files.map((f,i)=><button key={f.id} style={btn} onClick={()=>download(f)}>Download {i+1} · {f.kind} · {f.id}</button>)}
      <p role="status">{notice}</p>
    </div>
    {id&&<OfficePdfExport key={id} profileId={id}/>}
    <article className="print-sheet" style={sheet}>
      <header style={{borderBottom:`3px solid ${GOLD}`,paddingBottom:16,marginBottom:20,display:"flex",justifyContent:"space-between",gap:20,alignItems:"flex-start"}}><div><div style={{color:GREEN,fontSize:24,fontWeight:800}}>Anjuman-e-Araian Faisalabad</div><div style={{fontSize:14,color:"#555",marginTop:3}}>Confidential Matrimonial Candidate Form</div><div lang="ur" dir="rtl" style={{fontSize:15,color:GREEN,lineHeight:1.8}}>خفیہ امیدوار ریکارڈ | ازدواجی معاونت مرکز</div><div style={{fontSize:14,color:"#888",marginTop:5}}>Authorized private matching document · not for public distribution</div></div><div style={{textAlign:"right"}}><div style={{fontWeight:800,color:GREEN}}>{profile.profileCode}</div><div style={{fontSize:14,color:"#777",marginTop:4}}>Printed: {new Date().toLocaleString()}</div></div></header>
      <div style={{background:"#f5f8f6",border:`1px solid #d9e6dd`,padding:10,borderRadius:6,fontSize:14,color:"#56615a",marginBottom:18}}><ShieldCheck size={13} style={{verticalAlign:"-3px",marginRight:5}}/>Contains private candidate and reference information. Handle only within the authorized matrimonial process and according to independently verified adult candidate consent. This document is internal only.</div>
      <div className="mat-office-identity" style={{display:"flex",gap:18,breakInside:"avoid",alignItems:"center"}}>
        <div style={{width:175,border:"1px solid #c4cfc4",textAlign:"center"}}>
          <div style={{background:"#184735",color:"white",fontSize:15,padding:6}}>
            {profile.candidateConsent&&profile.status==="approved"&&privacy.photoVisibility==="mutual_interest"?
              (privacy.privateIntro?"Separate mutual photo approval required":"Only after mutual interest"):"Office only · Do not share"}
          </div>
          {profile.photoUrl?.startsWith("/api/matrimonial/private-file/")?<SecureMatrimonialImage src={profile.photoUrl} alt="Confidential candidate" style={{width:140,height:150,objectFit:"contain"}}/>:"No private photo"}
        </div>
        <div style={{fontSize:15,lineHeight:1.8}}><b>Office record · {profile.profileCode}</b>
          <div>Approval · {profile.status} | References recorded · {references.length}</div>
          <div>CNIC front · {files.some(f=>f.kind==="cnic-front")||d.cnicFrontUrl?"On file":"Missing"} | Back · {files.some(f=>f.kind==="cnic-back")||d.cnicBackUrl?"On file":"Missing"}</div>
          <div>Affidavit · {d.declaration?.affidavit?.version?`${d.declaration.affidavit.version} signed by ${d.declaration.affidavit.signerName} (${d.declaration.affidavit.relation})${d.declaration.at?" on "+new Date(d.declaration.at).toLocaleString("en-PK",{timeZone:"Asia/Karachi"}):""}`:profile.applicationSource==="admin_manual"?"Office form: sign Annexure A on paper":"Not signed"}</div>
          <div>Other office evidence · {files.filter(f=>f.kind==="supporting").length}</div>
          <div>Fee · {paymentLabel(profile)} | Supporting uploads · {profile.additionalPhotos?.length||0}</div>
          <div>Document receipt does not establish verification.</div>
        </div>
      </div>
      {d.family&&<Section title="Family details · خاندانی معلومات"><Grid><Item k="Father's name" v={d.family.fatherName}/><Item k="Father's occupation" v={d.family.fatherOccupation}/><Item k="Mother's occupation" v={d.family.motherOccupation}/><Item k="Biradari" v={d.family.biradari}/><Item k="Brothers (married)" v={d.family.brothers?`${d.family.brothers} (${d.family.brothersMarried||0})`:""}/><Item k="Sisters (married)" v={d.family.sisters?`${d.family.sisters} (${d.family.sistersMarried||0})`:""}/><Item k="House" v={d.family.houseStatus}/><Item k="Mother tongue" v={d.family.motherTongue}/><Item k="About me" v={d.family.aboutMe}/><Item k="About family" v={d.family.aboutFamily}/></Grid></Section>}
      {Object.values(pref.household||{}).some(Boolean)&&<Section title="Family record · internal"><Grid>{Object.entries(pref.household||{}).map(([k,v])=><Item key={k} k={k} v={v}/>)}</Grid></Section>}
      <Section title="Candidate Identification"><Grid><Item k="Full Name" v={profile.name}/><Item k="Candidate Email" v={profile.email}/><Item k="Private Contact" v={profile.contact}/><Item k="Managed For" v={profile.relationToCandidate}/><Item k="Gender" v={profile.gender}/><Item k="Age" v={profile.age}/><Item k="Date of Birth" v={profile.dateOfBirth}/><Item k="Height" v={feet(profile.heightCm)}/><Item k="Marital Status" v={profile.maritalStatus}/><Item k="Candidate Consent" v={consentText(profile)}/><Item k="Children" v={d.children}/></Grid></Section>
      <Section title="Location, Education & Career"><Grid><Item k="Country" v={profile.country}/><Item k="Province / State" v={profile.province}/><Item k="City" v={profile.city}/><Item k="Nationality" v={profile.nationality}/><Item k="Residence / Visa" v={profile.residenceStatus}/><Item k="Education" v={profile.education}/><Item k="Profession" v={profile.profession}/><Item k="Employment Type" v={profile.employmentType||d.employmentType}/><Item k="Position" v={d.work?.designation}/><Item k="Business / organisation" v={d.work?.businessName}/><Item k="Nature of business" v={d.work?.businessNature}/><Item k="Degree / subject" v={d.degree}/><Item k="Home district" v={d.homeDistrict}/>{(profile.employerType||d.employerType)&&<Item k="Employer Type" v={profile.employerType||d.employerType}/>}<Item k="Income Band" v={profile.incomeBand||d.incomeBand}/>{(profile.incomeBand||d.incomeBand)&&(profile.incomeBand||d.incomeBand)!=="Prefer not to say"&&<Item k="Currency" v={profile.currency}/>}</Grid></Section>
      <Section title="Family, Lifestyle & Intentions"><Grid><Item k="Family Setup" v={d.familySetup}/><Item k="Sect" v={d.sect}/><Item k="Languages" v={Array.isArray(d.languages)?d.languages.join(", "):d.languages}/><Item k="Hobbies" v={d.hobbies}/><Item k="Marriage Timeline" v={timeline}/><Item k="Relocation" v={d.relocation}/></Grid><Text k="Family Notes / Background" v={d.familyNotes||profile.familyBackground}/></Section>
      {Object.values(behavior).some((v:any)=>Number(v)>0)&&<Section title="Lifestyle & Behavior Compatibility Answers"><div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:"7px 14px"}}>{BEHAVIOR_QUESTIONS.map(q=><BehaviorItem key={q.key} label={q.label} value={behavior[q.key]}/>)}</div><div style={{fontSize:12,color:"#777",marginTop:8,lineHeight:1.5}}>Self-reported lifestyle/communication preferences used as soft compatibility signals. They are not a psychological diagnosis or suitability guarantee.</div></Section>}
      <Section title="Partner Preferences"><Pref label="Age" data={pref.age}/>{(feet(pref.height?.min)||feet(pref.height?.max))&&<Text k="Height" v={`${feet(pref.height?.min)||"Any"} to ${feet(pref.height?.max)||"any"}`}/>}{pref.partnerWork&&<Text k="Partner's work" v={pref.partnerWork==="home"?"At home":"Working"}/>}<Pref label="Education" data={pref.education}/><Pref label="Profession" data={pref.profession}/><Pref label="Country" data={pref.country}/><Pref label="City" data={pref.city}/><Pref label="Marital Status" data={pref.maritalStatus}/><Pref label="Residence Status" data={pref.residenceStatus}/><Pref label="Family Setup" data={pref.familySetup}/><Pref label="Sect" data={pref.sect}/><Pref label="Relocation" data={pref.relocation}/><Pref label="Income" data={pref.income}/><Text k="Other Expectations" v={pref.notes||profile.requirements}/></Section>
      <Section title="References / Verification">{references.length?<div style={{display:"grid",gap:8}}>{references.map((r,index)=><div key={index} style={{border:"1px solid #e4e7e5",borderRadius:6,padding:9,pageBreakInside:"avoid"}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong style={{color:GREEN,fontSize:14}}>Reference {index+1}: {r.name}</strong>{r.isMember&&<span style={{display:"inline-flex",alignItems:"center",gap:3,background:"#e7f7ec",color:"#166534",borderRadius:14,padding:"3px 6px",fontSize:12,fontWeight:800}}><BadgeCheck size={10}/>Anjuman Member {r.memberNo||""}</span>}</div><Grid><Item k="Profession" v={r.profession}/><Item k="Mobile" v={r.phone}/><Item k="City" v={r.city}/><Item k="Address / Area" v={r.address}/><Item k="Relationship / تعلق" v={r.relationship}/><Item k="Reference review / تصدیق" v={r.verificationStatus||"Not officially verified"}/><Item k="Member Record" v={r.isMember?"Historical membership indication; separate verification required":"Membership not established"}/></Grid></div>)}</div>:<div style={{fontSize:14,color:"#a16207",background:"#fff7ed",padding:8,borderRadius:6}}>References have not yet been recorded. Minimum two references are required on the updated workflow.</div>}</Section>
      <Section title="Privacy, Verification & Workflow"><Grid><Item k="Profile Status" v={profile.status}/><Item k="Quoted fee (PKR) / مقررہ فیس" v={profile.feeAmount}/><Item k="Payment Status" v={paymentLabel(profile)}/><Item k="Legal assistance request / قانونی معاونت" v={d.legalAssistanceRequested===true?"Requested; referral not authorized":"Not requested"}/><Item k="Verification" v={profile.verificationStatus}/><Item k="Profile & Match Readiness" v={`${profile.profileCompleteness||0}%`}/><Item k="Small profile" v={profile.showOnPortal?"Shown":"Hidden"}/><Item k="Photo Privacy" v={privacy.photoVisibility==="mutual_interest"?"Shown when both sides agree":"Hidden: office only"}/><Item k="Contact Privacy" v={privacy.contactVisibility==="mutual_interest"?"Given when both sides agree":"Office only"}/><Item k="Application Source" v={profile.applicationSource}/><Item k="Last Profile Email" v={profile.lastProfileEmailAt?new Date(profile.lastProfileEmailAt).toLocaleString():"Not sent"}/></Grid><Text k="Admin / Manager Note" v={profile.adminNote}/></Section>

      <footer style={footer}><span>Confidential · Anjuman-e-Araian Faisalabad Matrimonial Service</span><span>{profile.profileCode}</span></footer>
    </article>
    </>}

    <Annexure title="Annexure A · Adult candidate declaration / بالغ امیدوار کا بیان" code={profile.profileCode}>
      <Lead icon={<FileSignature size={19}/>} text="Unsigned draft AEA-MAT-V5.1-DRAFT-01. Separate adult candidate and representative declarations; legal approval required."/>
      {printMode==="declaration"&&<Section title="Candidate record / امیدوار کا ریکارڈ"><Grid><Item k="Case reference" v={profile.profileCode}/><Item k="Candidate name" v={profile.name}/><Item k="Application status" v={profile.status}/><Item k="Identity verification" v={profile.verificationStatus}/><Item k="Finance status" v={paymentLabel(profile)}/></Grid><p style={{fontSize:14}}>This unsigned form is not evidence that the candidate signed or that identity, consent or fees have been verified. Use the private saved application PDF for recorded declaration evidence.</p></Section>}
      <Clause n="1" text="I am the adult candidate and I personally make this declaration. A representative cannot sign or consent for me."/>
      <Clause n="2" text="I confirm that the information, documents, photographs, family details, education, employment and marital-status information supplied by me/us is, to the best of my/our knowledge, true and not deliberately misleading."/>
      <Clause n="3" text="I will promptly inform the matrimonial manager if any material information changes, including marital status, residence, contact information or availability for matching."/>
      <Clause n="4" text="I understand that compatibility percentages are computer-assisted decision support based on supplied profile/preferences. They are not a psychological assessment, background verification, recommendation or guarantee of marriage suitability or success."/>
      <Clause n="5" text="I consent to the use of the supplied information for private matching, committee/manager review and consent-controlled introductions in accordance with the selected privacy settings."/>
      <SignatureBlock/>
      <h3>Separate representative declaration / نمائندے کا الگ بیان</h3><p>I declare my relationship and authority accurately. My declaration does not replace the adult candidate’s independent consent.</p><p dir="rtl" lang="ur">میں اپنے رشتے اور اختیار کے بارے میں درست بیان دیتا یا دیتی ہوں۔ میری اجازت بالغ امیدوار کی آزادانہ رضامندی کا متبادل نہیں۔</p><Line label="Representative ID / relationship / authorization reference"/><Line label="Representative signature / date"/>
    </Annexure>

    {printMode==="full"&&<>
    <Annexure title="Annexure B · Matching, Introduction, Privacy & Responsibility Acknowledgement" code={profile.profileCode}>
      <Lead icon={<ShieldCheck size={19}/>} text="The service facilitates matching and introductions. Final verification, communication and decisions remain with the candidates and families."/>
      <Check text="Before consent, the other side may receive only an anonymized profile code, compatibility percentage and privacy-permitted basic profile information."/>
      <Check text="Name, photograph, phone/contact and sensitive information are released only according to the recorded consent workflow and privacy permissions."/>
      <Check text="The candidate/family is responsible for independently verifying identity, age, marital status, family background, education, employment/business, residence/visa status, financial claims and any other material fact before relying on it."/>
      <Check text="The service does not conduct or guarantee police, legal, financial, medical, immigration, employment or other specialist due diligence unless a specific verification is expressly recorded in writing."/>
      <Check text="Meetings, travel, gifts, loans, payments, engagement/marriage arrangements and any private communication or transaction between the parties are their own decisions and responsibility. No payment should be made to another candidate/family merely because a match was introduced by the service."/>
      <Check text="Either side may decline an introduction without receiving the other side's private contact details. A match score or acceptance of an introduction is not acceptance of a marriage proposal."/>
      <Check text="I understand that the service may suspend a profile or introduction where consent, identity, conduct or information appears unreliable, incomplete or inconsistent."/>
      <div style={legalNote}>This acknowledgement is intended to clarify the administrative matching service and does not exclude any legal responsibility that cannot lawfully be excluded. For a binding legal waiver or indemnity, the organization should have the final wording reviewed by its Pakistan-qualified legal adviser.</div>
      <SignatureBlock/>
    </Annexure>

    <Annexure title="Annexure C · Verification & Introduction Record" code={profile.profileCode}>
      <Lead icon={<CheckSquare2 size={19}/>} text="Office checklist for documenting what was actually checked and how consent/introduction was recorded."/>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9,marginTop:14}}>{[
        "Independent adult candidate consent evidence checked","Candidate photo on file","Identity document checked (if applicable)","Two references recorded","Education claim checked (if applicable)","Employment/business claim checked (if applicable)","Payment / service fee status recorded","Privacy settings explained","Match percentage shown to client","Other side reviewed anonymized basics","Consent method documented","Contact/photo release follows privacy settings",
      ].map(x=><div key={x} style={checkRow}>□ {x}</div>)}</div>
      <div style={{marginTop:18}}><Line label="Verification / consent notes" wide/><Line label="Match / request reference"/><Line label="Consent method (portal / phone / office / signed form / family meeting)" wide/><Line label="Date & time"/><Line label="Matrimonial manager / authorized officer"/><Line label="Officer signature"/></div>
      <div style={{marginTop:18,padding:11,border:`1px solid ${GOLD}`,background:"#fff9ec",fontSize:13,lineHeight:1.55,color:"#655b43"}}><strong>Record rule:</strong> tick or complete only items actually checked. A blank item must not be treated as verified.</div>
    </Annexure>

    <Annexure title="Annexure D · File acknowledgement and finance slip" code={profile.profileCode}>
      <p>Office use only · Registration {profile.status} · Fee recorded {profile.feeAmount===0?"Free":<>PKR {profile.feeAmount??"pending"}</>} · {paymentLabel(profile)}</p>
      <p>Application acknowledgement only. Issue a payment receipt against the reconciled finance ledger entry. Never request payment to a personal account.</p>
      <Line label="Application date / officer / next review"/><Line label="Items received and outstanding documents" wide/>
      <Line label="Finance receipt number and ledger reference"/><Line label="Amount received in figures and words / date / payment method"/>
      <Line label="Approved concession or refund reference, if applicable"/><Line label="Finance officer and applicant signatures"/>
      <h3>Voluntary declaration · read and sign separately</h3>
      <p>I am an adult acting freely. I may refuse an introduction, withhold consent or ask for closure. I will not pressure either family, demand dowry, gifts, transfers or a private commission, or seek payment in exchange for an introduction. I will not forward confidential information. This does not waive any lawful right, including mehr.</p>
      <p dir="rtl" lang="ur">میں اپنی آزاد مرضی سے شریک ہوں۔ میں کسی تعارف یا شادی کے لیے دباؤ نہیں ڈالوں گا یا گی۔ میں جہیز، تحفے، رقم یا کمیشن کی شرط نہیں رکھوں گا یا گی۔ دونوں خاندانوں کی عزت، حقِ انکار اور رازداری کا خیال رکھوں گا یا گی۔ اس بیان سے حق مہر یا کوئی قانونی حق ختم نہیں ہوتا۔</p>
      <Line label="Candidate / date"/><Line label="Authorised representative / relationship / date"/>
    </Annexure>
    <Annexure title="Annexure E · Case review and closure record" code={profile.profileCode}>
      <p>Profile {profile.profileCode} · Last recorded outcome {reviews[0]?.outcome||"No office review entered"}</p>
      {reviews.map((r,i)=><div key={r.version||i} style={{breakInside:"avoid",marginBottom:10}}><p>{r.createdAt.slice(0,10)} · {r.outcome} · {r.nextStep} · {r.nextDate?.slice(0,10)||"Not recorded"} · {r.evidence||"Not recorded"}</p>{r.minutes&&<Grid><Item k="Officer role / کردار" v={r.minutes.officerRole}/><Item k="Channel / ذریعہ" v={r.minutes.channel}/><Item k="Summary / خلاصہ" v={r.minutes.summary}/><Item k="Decision / فیصلہ" v={r.minutes.decision}/><Item k="Follow-up / آئندہ کارروائی" v={r.minutes.followUp}/></Grid>}</div>)}
      <p>Record a connection separately from a marriage. A family report remains unconfirmed until reviewed. Do not close the other candidate’s profile without authority.</p>
      <Line label="Candidate request / date / channel"/><Line label="Outcome and optional reason"/>
      <Line label="Evidence checked / reference only"/><Line label="Contact stopped / permissions reviewed / finance reconciled"/>
      <Line label="Retention review date and action"/><Line label="Officer and reviewing manager signatures / date"/>
    </Annexure>
    </>}
    <style>{`@page{size:A4;margin:12mm}
    .mat-office-print,.mat-office-print .print-sheet{box-sizing:border-box;overflow-wrap:anywhere}
    .mat-office-print .print-actions button:focus-visible,.mat-office-print .print-actions a:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}
    @media screen and (max-width:700px){
      .mat-office-print{padding:8px!important}
      .mat-office-print .print-sheet{padding:16px!important}
      .mat-office-print .print-sheet header{flex-wrap:wrap}
      .mat-office-print .mat-office-identity{flex-wrap:wrap}
      .mat-office-print .annexure-grid,.mat-office-print .office-print-grid{grid-template-columns:1fr!important}
      .mat-office-print .print-actions button,.mat-office-print .print-actions a{min-height:44px;box-sizing:border-box}
      .mat-office-print input[type=file]{max-width:100%}
    }
    @media print{
      body,.mat-office-print{background:white!important}
      .mat-office-print{padding:0!important;min-height:0!important}
      .mat-office-print .print-actions{display:none!important}
      .mat-office-print .print-sheet{box-shadow:none!important;width:100%!important;max-width:none!important;padding:0!important;margin:0!important;overflow-wrap:anywhere}
      .mat-office-print.full-packet .annexure{page-break-before:always;break-before:page}
      .mat-office-print.declaration-only .annexure{page-break-before:auto;break-before:auto}
      .mat-office-print .office-print-grid>div,.mat-office-print header,.mat-office-print footer{break-inside:avoid}
      .mat-office-print h2,.mat-office-print h3{break-after:avoid-page}
    }`}</style>
  </div>;
}
/** Older records sometimes hold feet in the centimetre box (for example 5). Those are not shown as a height. */
function feet(cm:any){const n=Number(cm);if(!(n>=100&&n<=250))return "";const i=Math.round(n/2.54);return `${Math.floor(i/12)} ft ${i%12} in`;}
function consentText(p:MatrimonialProfile){const d=p.profileData||{},o=d.officeConsent,day=(v:any)=>v?" on "+new Date(v).toLocaleDateString("en-GB",{timeZone:"Asia/Karachi"}):"";if(!p.candidateConsent)return "Not recorded";if(o?.agreed)return (o.told==="family"?"Family told the office":"Candidate told the office")+day(o.at);if(d.familyConsent?.agreed)return `Declared by ${d.familyConsent.relation||"family"}`+day(d.familyConsent.at);return p.applicationSource==="self_service"?"Given by the candidate"+day((p as any).candidateConsentAt):"Recorded on the old form";}
function formatTimeline(value:any,unit:any,flexibility:any){if(!value)return "";const n=Number(value);const u=String(unit||"months");return `Within ${n} ${u}${flexibility==="flexible"?" (flexible)":""}`;}
function Section({title,children}:{title:string;children:React.ReactNode}){return <section style={{marginBottom:20}}><h2 style={{fontSize:16,color:GREEN,borderBottom:"1px solid #ddd",paddingBottom:5,margin:"0 0 10px"}}>{title}</h2>{children}</section>}
function Grid({children}:{children:React.ReactNode}){return <div className="office-print-grid" style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:"8px 14px",marginTop:7}}>{children}</div>}
function Item({k,v}:{k:string;v:any}){if(v===undefined||v===null||String(v).trim()==="")return null;return <div><div style={{fontSize:12,color:"#888",textTransform:"uppercase",fontWeight:700}}>{k}</div><div dir="auto" style={{fontSize:15,lineHeight:1.75,color:"#222",marginTop:2,overflowWrap:"anywhere",whiteSpace:"pre-wrap"}}>{String(v)}</div></div>}
function BehaviorItem({label,value}:{label:string;value:any}){const n=Number(value||0);if(n<1||n>5)return null;return <div style={{border:"1px solid #eee",borderRadius:5,padding:6}}><div style={{fontSize:12,color:"#777",fontWeight:700}}>{label}</div><div style={{fontSize:14,color:GREEN,fontWeight:800,marginTop:2}}>{n}/5</div></div>}
function Text({k,v}:{k:string;v:any}){if(!v)return null;return <div style={{marginTop:9}}><div style={{fontSize:12,color:"#888",textTransform:"uppercase",fontWeight:700}}>{k}</div><div dir="auto" style={{fontSize:15,lineHeight:1.8,color:"#333",whiteSpace:"pre-wrap",overflowWrap:"anywhere",marginTop:2}}>{String(v)}</div></div>}
function Pref({label,data}:{label:string;data:any}){if(!data||typeof data!=="object")return null;const primary=Array.isArray(data.primary)?data.primary.join(", "):"",secondary=Array.isArray(data.secondary)?data.secondary.join(", "):"",acceptable=Array.isArray(data.acceptable)?data.acceptable.join(", "):"";const range=data.min||data.max?`${data.min||"Any"} – ${data.max||"Any"}`:"";const income=data.minimum?`Minimum ${data.minimum}`:"";if(!primary&&!secondary&&!acceptable&&!range&&!income)return null;return <div style={{display:"grid",gridTemplateColumns:"130px 1fr",gap:8,borderBottom:"1px dotted #ddd",padding:"5px 0",fontSize:13}}><strong style={{color:GREEN}}>{label}</strong><span>{range||income||mergedChoices({primary,secondary,acceptable,importance:""})} {data.importance?`[${String(data.importance).replace(/_/g," ")}]`:""}</span></div>}
function Annexure({title,code,children}:{title:string;code?:string;children:React.ReactNode}){return <article className="annexure print-sheet" style={sheet}><header style={{borderBottom:`3px solid ${GOLD}`,paddingBottom:12,marginBottom:16,display:"flex",justifyContent:"space-between",gap:12}}><div><div style={{fontSize:20,color:GREEN,fontWeight:900}}>Anjuman-e-Araian Faisalabad</div><h1 style={{fontSize:15,margin:"5px 0 0",color:"#333"}}>{title}</h1></div><strong style={{color:GREEN,fontSize:14}}>{code}</strong></header>{children}<footer style={footer}><span>Confidential Matrimonial Service Annexure</span><span>{code}</span></footer></article>}
function Lead({icon,text}:{icon:React.ReactNode;text:string}){return <div style={{display:"flex",gap:9,alignItems:"flex-start",background:"#f2f8f4",border:"1px solid #d9e7dd",borderRadius:8,padding:11,color:GREEN,fontSize:14,lineHeight:1.6}}><span style={{flexShrink:0,color:GOLD}}>{icon}</span><strong>{text}</strong></div>}
function Clause({n,text}:{n:string;text:string}){return <div style={{display:"grid",gridTemplateColumns:"25px 1fr",gap:8,marginTop:11,fontSize:14,lineHeight:1.6,color:"#333"}}><span style={{width:22,height:22,borderRadius:"50%",background:GREEN,color:"white",display:"grid",placeItems:"center",fontSize:13,fontWeight:900}}>{n}</span><span>{text}</span></div>}
function Check({text}:{text:string}){return <div style={{display:"grid",gridTemplateColumns:"20px 1fr",gap:7,marginTop:10,fontSize:14,lineHeight:1.55,color:"#333"}}><span style={{fontSize:15,color:GREEN}}>□</span><span>{text}</span></div>}
function SignatureBlock(){return <div className="annexure-grid" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"20px 28px",marginTop:28}}><Line label="Adult candidate name / بالغ امیدوار کا نام"/><Line label="Relationship to Candidate"/><Line label="CNIC / ID No. (if recorded for verification)"/><Line label="Mobile / Contact"/><Line label="Signature / Thumb Impression"/><Line label="Date"/><Line label="Witness / Authorized Officer"/><Line label="Officer Signature & Date"/></div>}
function Line({label,wide=false}:{label:string;wide?:boolean}){return <div style={{gridColumn:wide?"1 / -1":undefined,marginTop:14}}><div style={{borderBottom:"1px solid #555",height:20}}/><div style={{fontSize:12,color:"#777",marginTop:3}}>{label}</div></div>}
const sheet:React.CSSProperties={maxWidth:900,margin:"0 auto 20px",background:"white",padding:"38px 42px",boxShadow:"0 5px 25px rgba(0,0,0,.12)"};
const footer:React.CSSProperties={borderTop:"1px solid #ddd",marginTop:26,paddingTop:14,fontSize:13,color:"#777",display:"flex",justifyContent:"space-between"};
const checkRow:React.CSSProperties={border:"1px solid #e5e7e5",borderRadius:6,padding:8,fontSize:13,color:"#3f4a43"};
const legalNote:React.CSSProperties={marginTop:16,background:"#f8f5ef",border:"1px solid #e4ded1",borderRadius:7,padding:10,fontSize:13,lineHeight:1.55,color:"#686257"};
const btn:React.CSSProperties={display:"inline-flex",alignItems:"center",gap:5,background:"white",color:GREEN,border:"1px solid #ccd8cf",borderRadius:7,padding:"11px 14px",minHeight:44,boxSizing:"border-box",cursor:"pointer",textDecoration:"none",fontSize:15,fontWeight:800};
const primary:React.CSSProperties={...btn,background:GREEN,color:"white",cursor:"pointer"};
