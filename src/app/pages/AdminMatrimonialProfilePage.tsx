import {OtherChoice, HeightFeetInches} from "../components/ui/OtherChoice";
import {ProtectedSummaryActions} from "../components/admin/ProtectedSummaryActions";
import {apiClient} from "../lib/apiClient";
import {FamilySummary} from "./FamilySummary";
import {LegacyConsentOffice} from "../components/admin/LegacyConsentEvidence";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { ArrowLeft, CheckCircle, FileCheck2, Loader2, Save, ShieldCheck, Upload } from "lucide-react";
import { useAdmin } from "../context/AdminContext";
import { createMatrimonialAdmin, fetchAdminMatrimonial, MatrimonialProfile, updateMatrimonial, updateMatrimonialStatus } from "../lib/matrimonialStore";
import { uploadFile } from "../lib/upload";
import { LegalAssistanceRequest } from "../components/matrimonial/LegalAssistanceRequest";
import { MultiImageUpload } from "../components/ui/MultiImageUpload";
import { BehaviorQuestionnaire, ReadinessPanel, TimelineField } from "../components/matrimonial/MatrimonialSmartFields";
import { MatrimonialOfficeSteps } from "../components/admin/MatrimonialOfficeSteps";
import { SearchPicker } from "../components/ui/SearchPicker";
import { LEGAL_CALL_TIMES, LEGAL_TOPICS } from "../lib/matrimonialLegalRequest";
import { citiesForProvince, pakistanCitiesByProvince } from "../lib/pakistanLocations";
import {
  CONTACT_PRIVACY_OPTIONS, EDUCATION_OPTIONS, EMPLOYMENT_TYPE_OPTIONS, FAMILY_SETUP_OPTIONS, IMPORTANCE_OPTIONS, INCOME_BANDS,
  MARITAL_STATUS_OPTIONS, PHOTO_PRIVACY_OPTIONS, PROFESSION_OPTIONS, RESIDENCE_STATUS_OPTIONS, SECT_OPTIONS,
} from "../lib/matrimonialOptions";
import {
  BehaviorAnswers, BehaviorKey, TimelineFlexibility, TimelineUnit, blankBehaviorAnswers, calculateMatrimonialReadiness,
  normalizeTimelineDays, parseLegacyTimeline, timelineLabel,
} from "../lib/matrimonialCompatibility";
import { FeeWaiverPanel } from "../components/admin/FeeWaiverPanel";

const GREEN = "#1a4d2e", GOLD = "#c8a04a";
const PROVINCES = Object.keys(pakistanCitiesByProvince);
const COUNTRIES = ["Pakistan","United Arab Emirates","Saudi Arabia","Qatar","Oman","Bahrain","Kuwait","United Kingdom","United States","Canada","Australia","Germany","Other"];
const RELATIONS = ["Self","Son","Daughter","Brother","Sister","Other family member"];

type Layer = { primary:string; secondary:string; acceptable:string; importance:string };
type State = {
  approvedMemberNo?:string;
  legalAssistanceRequested?:boolean;
  legalAssistanceExisting?:boolean;
  name:string; relationToCandidate:string; candidateConsent:boolean; gender:"male"|"female"; age:string; dateOfBirth:string; heightCm:string; maritalStatus:string;
  country:string; province:string; city:string; nationality:string; residenceStatus:string; education:string; profession:string; employmentType:string; employerType:string; incomeBand:string; currency:string;
  contact:string; familySetup:string; sect:string; languages:string; hobbies:string; familyNotes:string; relocation:string;
  timelineValue:string; timelineUnit:TimelineUnit; timelineFlexibility:TimelineFlexibility; behaviorAnswers:BehaviorAnswers;
  photoUrl:string; additionalPhotos:string[]; paymentProofUrl:string; status:"pending"|"approved"|"rejected"; paymentStatus:string; showOnPortal:boolean; isFeatured:boolean; adminNote:string; verificationStatus:string;
  ageMin:string; ageMax:string; ageImportance:string; heightMin:string; heightMax:string; heightImportance:string; educationPref:Layer; professionPref:Layer; countryPref:Layer; cityPref:Layer; maritalPref:Layer; familyPref:Layer; residencePref:Layer; relocationPref:Layer; incomeMinimum:string; incomeImportance:string; partnerNotes:string;
  shareAgeRange:boolean;shareGroup:boolean; shareInstitution:boolean; privateIntro:boolean; household:Record<string,string>; photoVisibility:string; contactVisibility:string; broadLocation:boolean; showHeight:boolean;
};

const layer = ():Layer => ({ primary:"", secondary:"", acceptable:"", importance:"preferred" });
const blank = ():State => ({
  name:"", relationToCandidate:"Self", candidateConsent:false, gender:"male", age:"", dateOfBirth:"", heightCm:"", maritalStatus:"Never Married",
  country:"Pakistan", province:"Punjab", city:"Faisalabad", nationality:"Pakistani", residenceStatus:"Pakistan Resident", education:"", profession:"", employmentType:"", employerType:"", incomeBand:"Prefer not to say", currency:"PKR",
  contact:"", familySetup:"", sect:"Prefer not to specify", languages:"", hobbies:"", familyNotes:"", relocation:"",
  timelineValue:"", timelineUnit:"months", timelineFlexibility:"flexible", behaviorAnswers:blankBehaviorAnswers(),
  photoUrl:"", additionalPhotos:[], paymentProofUrl:"", status:"pending", paymentStatus:"pending", showOnPortal:false, isFeatured:false, adminNote:"Entered by matrimonial manager/admin.", verificationStatus:"unverified",
  ageMin:"", ageMax:"", ageImportance:"must", heightMin:"", heightMax:"", heightImportance:"nice to have", educationPref:layer(), professionPref:layer(), countryPref:layer(), cityPref:layer(), maritalPref:layer(), familyPref:layer(), residencePref:layer(), relocationPref:layer(), incomeMinimum:"", incomeImportance:"preferred", partnerNotes:"",
  shareAgeRange:false,shareGroup:false,shareInstitution:false,privateIntro:false, household:{}, photoVisibility:"admin_only", contactVisibility:"admin_only", broadLocation:false, showHeight:false,
});

const split = (v:string) => v.split(",").map((x) => x.trim()).filter(Boolean);
const layerObj = (v:Layer) => ({ primary:split(v.primary), secondary:split(v.secondary), acceptable:split(v.acceptable), importance:v.importance });
const fromLayer = (x:any):Layer => ({ primary:Array.isArray(x?.primary)?x.primary.join(", "):"", secondary:Array.isArray(x?.secondary)?x.secondary.join(", "):"", acceptable:Array.isArray(x?.acceptable)?x.acceptable.join(", "):"", importance:x?.importance||"preferred" });

function fromProfile(p:MatrimonialProfile):State {
  const d = p.profileData || {}, q = p.preferenceData || {}, v = p.privacyData || {};
  const legacyTimeline = parseLegacyTimeline(d.marriageTimeline);
  return {
    ...blank(), legalAssistanceExisting:d.legalAssistanceRequested===true,
    name:p.name||"", relationToCandidate:p.relationToCandidate||"Self", candidateConsent:Boolean(p.candidateConsent), gender:(p.gender as any)||"male", age:p.age||"", dateOfBirth:p.dateOfBirth||"", heightCm:p.heightCm?String(p.heightCm):"", maritalStatus:p.maritalStatus||d.maritalStatus||"Never Married",
    country:p.country||"Pakistan", province:p.province||"", city:p.city||"", nationality:p.nationality||d.nationality||"", residenceStatus:p.residenceStatus||d.residenceStatus||"", education:p.education||"", profession:p.profession||"", employmentType:p.employmentType||d.employmentType||"", employerType:p.employerType||d.employerType||"", incomeBand:p.incomeBand||d.incomeBand||"Prefer not to say", currency:p.currency||"PKR",
    contact:p.contact||"", familySetup:d.familySetup||"", sect:d.sect||"Prefer not to specify", languages:Array.isArray(d.languages)?d.languages.join(", "):"", hobbies:d.hobbies||"", familyNotes:d.familyNotes||p.familyBackground||"", relocation:d.relocation||"",
    timelineValue:d.marriageTimelineValue?String(d.marriageTimelineValue):legacyTimeline.value, timelineUnit:(d.marriageTimelineUnit||legacyTimeline.unit) as TimelineUnit, timelineFlexibility:(d.marriageTimelineFlexibility||legacyTimeline.flexibility) as TimelineFlexibility, behaviorAnswers:{...blankBehaviorAnswers(),...(d.behavior||{})},
    photoUrl:p.photoUrl||"", additionalPhotos:p.additionalPhotos||[], paymentProofUrl:p.paymentProofUrl||"", status:(p.status as any)||"pending", paymentStatus:p.paymentStatus||"pending", showOnPortal:Boolean(p.showOnPortal), isFeatured:Boolean(p.isFeatured), adminNote:p.adminNote||"", verificationStatus:p.verificationStatus||"unverified",
    ageMin:q.age?.min?String(q.age.min):"", ageMax:q.age?.max?String(q.age.max):"", ageImportance:q.age?.importance||"must", heightMin:q.height?.min?String(q.height.min):"", heightMax:q.height?.max?String(q.height.max):"", heightImportance:q.height?.importance||"nice to have",
    educationPref:fromLayer(q.education), professionPref:fromLayer(q.profession), countryPref:fromLayer(q.country), cityPref:fromLayer(q.city), maritalPref:fromLayer(q.maritalStatus), familyPref:fromLayer(q.familySetup), residencePref:fromLayer(q.residenceStatus), relocationPref:fromLayer(q.relocation), incomeMinimum:q.income?.minimum?String(q.income.minimum):"", incomeImportance:q.income?.importance||"preferred", partnerNotes:q.notes||"",
    shareAgeRange:v.shareAgeRange===true,shareGroup:v.shareGroup===true,shareInstitution:v.shareInstitution===true,privateIntro:v.privateIntro===true, household:q.household||{}, photoVisibility:v.photoVisibility||"admin_only", contactVisibility:v.contactVisibility||"admin_only", broadLocation:v.broadLocation===true, showHeight:v.showHeight===true,
  };
}

export function AdminMatrimonialProfilePage() {
  const { isAdmin, role } = useAdmin();
  const allowed = ["admin","super_admin","welfare_manager","matrimonial_manager"].includes(String(role||""));
  const { id } = useParams();
  const editing = Boolean(id);
  const tabFromHash=(): "review"|"profile"|"verification"|"documents" => window.location.hash==="#case-profile"?"profile":window.location.hash==="#case-verification"?"verification":window.location.hash==="#case-documents"?"documents":"review";
  const [caseTab,setCaseTab]=useState(tabFromHash);
  useEffect(()=>{const sync=()=>setCaseTab(tabFromHash());sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[id]);
  const navigate = useNavigate();
  const [form,setForm] = useState<State>(()=>blank());
  const [loading,setLoading] = useState(editing);
  const [loadedProfile,setLoadedProfile] = useState<MatrimonialProfile|null>(null);
  const [saving,setSaving] = useState(false);
  const [approvalNote,setApprovalNote] = useState("");
  const [officeAccepted,setOfficeAccepted]=useState<boolean|null>(null);
  const [officeBusy,setOfficeBusy]=useState(false);
  useEffect(()=>{let live=true;setOfficeAccepted(null);if(!loadedProfile||loadedProfile.status!=="pending")return;apiClient<{accepted:boolean}>("/matrimonial/"+encodeURIComponent(loadedProfile.id)+"/office-processing",{cache:"no-store"}).then(v=>{if(live)setOfficeAccepted(v.accepted)}).catch(()=>{});return()=>{live=false}},[loadedProfile?.id,loadedProfile?.updatedAt,loadedProfile?.status]);
  async function acceptOfficeProcessing(){if(!loadedProfile||officeBusy||!["admin","super_admin"].includes(String(role))||!loadedProfile.updatedAt||approvalNote.trim().length<5)return;setOfficeBusy(true);setError("");try{const v=await apiClient<{accepted:boolean}>("/matrimonial/"+encodeURIComponent(loadedProfile.id)+"/office-processing",{method:"POST",body:JSON.stringify({expectedUpdatedAt:loadedProfile.updatedAt,reason:approvalNote.trim()})});setOfficeAccepted(v.accepted);}catch(e:any){setError(e?.message||"Unable to record office decision.");}finally{setOfficeBusy(false)}}
  const [uploading,setUploading] = useState<Record<string,boolean>>({});
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");
  const cities = useMemo(() => form.country === "Pakistan" ? citiesForProvince(form.province) : [], [form.country, form.province]);
  const readiness = useMemo(() => calculateMatrimonialReadiness(form as any), [form]);

  useEffect(() => {
    let live = true;
    setLoadedProfile(null); setError(""); setSuccess(""); setApprovalNote("");
    if (!editing || !id || !isAdmin || !allowed) {
      setForm(blank()); setLoading(false);
      return;
    }
    setLoading(true);
    (async () => {
      try {
        const p = await fetchAdminMatrimonial(id);
        if (live) { setLoadedProfile(p); setForm(fromProfile(p)); }
      } catch (e:any) { if (live) setError(e?.message || "Could not load candidate profile."); }
      finally { if (live) setLoading(false); }
    })();
    return () => { live=false; };
  }, [id,isAdmin,allowed,editing]);

  if (!isAdmin || !allowed) return <Navigate to="/admin" replace/>;

  const set = (k:keyof State,v:any) => { setForm((o) => ({...o,[k]:v})); setError(""); };
  const setLayer = (k:keyof Pick<State,"educationPref"|"professionPref"|"countryPref"|"cityPref"|"maritalPref"|"familyPref"|"residencePref"|"relocationPref">,c:keyof Layer,v:string) => setForm((o) => ({...o,[k]:{...(o[k] as Layer),[c]:v}}));
  const setBehavior = (key:BehaviorKey,value:number|undefined) => setForm((o) => ({...o,behaviorAnswers:{...o.behaviorAnswers,[key]:value}}));
  const upload = (k:"photoUrl"|"paymentProofUrl") => async(e:React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    setUploading((o)=>({...o,[k]:true}));
    try { set(k, await uploadFile(f,k==="photoUrl"?"matrimonial-photo":"matrimonial-payment-proof")); }
    catch (x:any) { setError(x?.message||"Upload failed."); }
    finally { setUploading((o)=>({...o,[k]:false})); e.target.value=""; }
  };

  const save = async(e:React.FormEvent) => {
    e.preventDefault();
    setSuccess("");
    if (editing && (!loadedProfile?.updatedAt || loadedProfile.id !== id)) { setError("Candidate record is not loaded. Reopen the record before saving."); return; }
    if (!form.name.trim() || !form.age || !form.city.trim() || !form.education || !form.profession || !form.contact.trim()) { setError("Name, age, city, education, profession and private contact are required."); return; }
    if (form.status === "approved" && !form.candidateConsent) { setError("Record candidate/guardian consent before approval."); return; }
    // Finance clearance is authoritative; never require a duplicate upload on an already cleared case.
    if (form.showOnPortal && form.status !== "approved") { setError("Approve the profile before enabling matching visibility."); return; }
    if (form.status === "approved" && loadedProfile?.status!=="approved") { setError("Use the separate approval action for a saved profile."); return; }
    if(form.privateIntro&&(!form.candidateConsent||Number(form.age)<18||form.contactVisibility!=="mutual_interest")){setError("Private introductions require adult consent and mutual contact privacy.");return;}
    const cleared = ["received", "verified"].includes(form.paymentStatus);
    const paymentStatus = !cleared && form.paymentProofUrl && form.paymentStatus === "pending"
      ? "submitted" : form.paymentStatus;
    const timelineDays = normalizeTimelineDays(form.timelineValue,form.timelineUnit);
    const profileData = {
      ...(loadedProfile?.profileData||{}),
      familySetup:form.familySetup, sect:form.sect, languages:split(form.languages), hobbies:form.hobbies, familyNotes:form.familyNotes, relocation:form.relocation,
      marriageTimeline:timelineLabel(form.timelineValue,form.timelineUnit,form.timelineFlexibility), marriageTimelineValue:Number(form.timelineValue||0)||undefined, marriageTimelineUnit:form.timelineUnit, marriageTimelineDays:timelineDays||undefined, marriageTimelineFlexibility:form.timelineFlexibility,
      behavior:form.behaviorAnswers,
      employmentType:form.employmentType, employerType:form.employerType, incomeBand:form.incomeBand, nationality:form.nationality, residenceStatus:form.residenceStatus,
    };
    const preferenceData = {
      ...(loadedProfile?.preferenceData||{}),
      age:{min:Number(form.ageMin||0)||undefined,max:Number(form.ageMax||0)||undefined,importance:form.ageImportance}, height:{min:Number(form.heightMin||0)||undefined,max:Number(form.heightMax||0)||undefined,importance:form.heightImportance},
      education:layerObj(form.educationPref), profession:layerObj(form.professionPref), country:layerObj(form.countryPref), city:layerObj(form.cityPref), maritalStatus:layerObj(form.maritalPref), familySetup:layerObj(form.familyPref), residenceStatus:layerObj(form.residencePref), relocation:layerObj(form.relocationPref),
      income:{minimum:Number(form.incomeMinimum||0)||undefined,importance:form.incomeImportance}, notes:form.partnerNotes, household:form.household,
    };
    const payload:any = {
      name:form.name.trim(), relationToCandidate:form.relationToCandidate, candidateConsent:form.candidateConsent, gender:form.gender, age:form.age, dateOfBirth:form.dateOfBirth||undefined, heightCm:form.heightCm?Number(form.heightCm):null, maritalStatus:form.maritalStatus,
      country:form.country, province:form.province, city:form.city, nationality:form.nationality, residenceStatus:form.residenceStatus, education:form.education, profession:form.profession, employmentType:form.employmentType, employerType:form.employerType, incomeBand:form.incomeBand, currency:form.currency, contact:form.contact.trim(),
      familyBackground:[`Family setup: ${form.familySetup||"Not specified"}`,form.familyNotes].filter(Boolean).join(" | "), requirements:[`Age: ${form.ageMin||"Any"}-${form.ageMax||"Any"}`,form.partnerNotes].filter(Boolean).join(" | "),
      legalAssistanceRequested:form.legalAssistanceRequested,
      profileData, preferenceData, privacyData:{...(loadedProfile?.privacyData||{}),shareAgeRange:form.shareAgeRange,shareGroup:form.shareGroup,shareInstitution:form.shareInstitution,privateIntro:form.privateIntro,profileVisibility:"matches_only",photoVisibility:form.photoVisibility,contactVisibility:form.contactVisibility,broadLocation:form.broadLocation,showHeight:form.showHeight},
      photoUrl:form.photoUrl||undefined, paymentProofUrl:form.paymentProofUrl||undefined, additionalPhotos:form.additionalPhotos, status:form.status, paymentStatus, showOnPortal:form.showOnPortal, isFeatured:form.isFeatured, adminNote:form.adminNote, verificationStatus:form.verificationStatus, applicationSource:"admin_manual",
    };
    setSaving(true); setError("");
    try {
      if (editing && id) {
        const original=fromProfile(loadedProfile!);
        const changed=(Object.keys(form) as (keyof State)[]).filter(key=>JSON.stringify(form[key])!==JSON.stringify(original[key]));
        const reviewFields=new Set<keyof State>(["status","adminNote","verificationStatus","showOnPortal","isFeatured"]);
        // A note, status or verification edit must not rewrite the entire candidate profile
        // or replace a candidate's existing consent provenance with an office assertion.
        const reviewOnly=changed.every(key=>reviewFields.has(key));
        if(!changed.length){setSuccess("No changes to save.");return;}
        if(!reviewOnly&&loadedProfile?.status==="approved"&&form.status==="approved"){
          throw new Error("Save material profile corrections as Pending Review and obtain any required renewed candidate consent before approval.");
        }
        const request=reviewOnly?Object.fromEntries(changed.map(key=>[key,form[key]])):payload;
        await updateMatrimonial(id,{...request,expectedUpdatedAt:loadedProfile?.updatedAt});
        let confirmed:MatrimonialProfile;
        try { confirmed=await fetchAdminMatrimonial(id); }
        catch { setLoadedProfile(null); throw new Error("Save was accepted but the stored record could not be reloaded. Reopen the candidate before making another change."); }
        setLoadedProfile(confirmed); setForm(fromProfile(confirmed));
        if (confirmed.status!==payload.status || confirmed.showOnPortal!==payload.showOnPortal || confirmed.verificationStatus!==payload.verificationStatus) {
          throw new Error("The stored status differs from the requested status. Review the latest record before proceeding.");
        }
        setSuccess("Candidate profile saved and stored status confirmed.");
      }
      else { const created = await createMatrimonialAdmin({...payload,approvedMemberNo:form.approvedMemberNo?.trim()||undefined}); setSuccess(`Candidate profile created: ${created.profileCode}`); }
      sessionStorage.removeItem("araian_admin_matrimonial_draft");
      window.scrollTo({top:0,behavior:"smooth"});
    } catch (x:any) { setError(x?.message||"Candidate profile could not be saved."); window.scrollTo({top:0,behavior:"smooth"}); }
    finally { setSaving(false); }
  };

  const unsaved=Boolean(loadedProfile && JSON.stringify(form)!==JSON.stringify(fromProfile(loadedProfile)));
  const approveStored = async () => {
    if (!id || !loadedProfile?.updatedAt || loadedProfile.id!==id || saving || unsaved ||
        !Array.isArray(loadedProfile.approvalBlockers) || loadedProfile.approvalBlockers.length || approvalNote.trim().length<5) return;
    if (!window.confirm("Record an administrative approval of this saved record? This does not authorize publication.")) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      await updateMatrimonialStatus(id,"approved",undefined,approvalNote.trim(),undefined,loadedProfile.updatedAt);
      const confirmed=await fetchAdminMatrimonial(id).catch(()=>null);
      if(!confirmed){setLoadedProfile(null);throw new Error("Approval response received, but the stored record could not be reloaded. Reopen before taking further action.");}
      setLoadedProfile(confirmed);setForm(fromProfile(confirmed));
      if(confirmed.status!=="approved")throw new Error("Approval has not been confirmed by stored status.");
      setApprovalNote("");setSuccess("Administrative approval saved and confirmed. Publication permissions remain separate.");
    }catch(e:any){setError(e?.message||"Approval could not be verified.");}
    finally{setSaving(false);}
  };

  if (loading) return <div style={{minHeight:"100vh",display:"grid",placeItems:"center",background:"#f8f5ef",color:"#3d4c44"}}><Loader2 className="spin"/> Loading candidate profile...</div>;

  if (editing && loadedProfile?.id !== id) return <div style={{maxWidth:760,margin:"30px auto",padding:20}}><div role="alert" style={errorBox}>{error || "Candidate record unavailable. Reopen the record."}</div><Link to="/admin/matrimonial" style={secondary}>Return to Registry</Link></div>;

  return <div style={{minHeight:"100vh",background:"#f8f5ef",padding:"26px 20px 65px",fontFamily:"Lato, sans-serif"}}><div style={{maxWidth:980,margin:"0 auto"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap",marginBottom:18}}><div><h1 style={{color:GREEN,fontFamily:"'Playfair Display', serif",margin:0}}>{editing?"Candidate Case File":"Add Client / Candidate"}</h1><p style={{margin:"5px 0 0",color:"#3d4c44",fontSize: 14}}>Private manager form with structured matching, behavior and consent controls.</p></div><Link to="/admin/matrimonial" style={{color:GREEN,textDecoration:"none",fontWeight:800,fontSize: 14,display:"inline-flex",gap:5,alignItems:"center"}}><ArrowLeft size={14}/>Matrimonial Control Center</Link></div>
    {id&&<nav aria-label="Case sections" className="case-nav" style={{...card,display:"flex",gap:8,flexWrap:"wrap",marginBottom:14,padding:12}}>{([["review","Review & decision","case-approval"],["profile","Profile details","case-profile"],["verification","Verification","case-verification"],["documents","PDF & documents","case-documents"]] as const).map(([tab,label,hash])=><a key={tab} href={"#"+hash} aria-current={caseTab===tab?"page":undefined} style={{...secondary,minHeight:44,boxSizing:"border-box",textDecoration:"none",background:caseTab===tab?GREEN:"white",color:caseTab===tab?"white":GREEN}}>{label}</a>)}{["admin","super_admin"].includes(String(role))&&<Link to={`/admin/finance?matrimonialCaseId=${encodeURIComponent(id)}#matrimonial-intake`} style={{...secondary,textDecoration:"none"}}>Finance record</Link>}</nav>}
    {editing&&<p style={{fontSize:14,color:"#526159"}}>Case file / {caseTab==="review"?"Review & decision":caseTab==="profile"?"Profile details":caseTab==="verification"?"Verification":"PDF & documents"}{unsaved?" · Unsaved changes":""}</p>}
    {id&&caseTab==="documents"&&<section id="case-documents" style={{...card,marginBottom:14}}><h2 style={{fontSize:20,color:GREEN,marginTop:0}}>Documents & sharing</h2><Link to={`/admin/matrimonial/print/${id}`} style={{...secondary,textDecoration:"none",marginBottom:12}}>Open confidential office file</Link>{unsaved?<p role="status">Save changes before preparing documents from the case.</p>:<><ProtectedSummaryActions key={id+loadedProfile?.updatedAt} endpoint={"/matrimonial/"+encodeURIComponent(id)+"/submission-summary"} allowShare={false}/><FamilySummary key={id+loadedProfile?.updatedAt} id={id}/></>}</section>}
    {editing&&loadedProfile&&caseTab==="review"&&<MatrimonialOfficeSteps key={loadedProfile.id+loadedProfile.updatedAt} profile={loadedProfile} role={String(role||"")} unsaved={unsaved}/>}
    <section id="case-approval" hidden={editing&&caseTab!=="review"} aria-label="Stored approval status" style={{...card,marginBottom:14,scrollMarginTop:16}}>
      <h2 style={{fontSize:18,color:GREEN,marginTop:0}}>Approval status · منظوری کی صورت حال</h2>
      {error&&<div role="alert" style={errorBox}>{error}</div>}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:10}}>
        <div><strong>Profile status</strong><br/>{loadedProfile?.status||"pending"}</div>
        <div><strong>Finance status</strong><br/>{loadedProfile?.paymentStatus||"pending"}</div>
        <div><strong>Verification</strong><br/>{loadedProfile?.verificationStatus||"unverified"}</div>
        <div><strong>Consent record</strong><br/>{loadedProfile?.candidateConsent?"Recorded; independent review required":"Not recorded"}</div>
      </div>
      <p style={{fontSize: 14,lineHeight:1.6}}>Finance clearance and official verification remain separate. Saving a form does not certify consent or authorize publication.</p>
      {loadedProfile&&<div>
        <CaseNotifications key={loadedProfile.id+loadedProfile.updatedAt} id={loadedProfile.id} canRetry={["admin","super_admin"].includes(String(role))}/>
        <p>Service fee {loadedProfile.feeAmount===0?"FREE":"PKR "+loadedProfile.feeAmount} · Payment timing {loadedProfile.profileData?.declaration?.timing||"Not recorded"}</p>
        {role==="super_admin"&&<button type="button" style={primary} disabled={saving||unsaved} onClick={async()=>{
          const fee=Number(window.prompt("Revised service fee, PKR",String(loadedProfile.feeAmount)));
          if(!Number.isSafeInteger(fee)||fee<0){setError("Enter a whole-rupee service fee. To make a case free, use the fee waiver below (Super Admin + Finance).");return;}
          const reason=window.prompt("Reason for revision. This will return the case to review and disable visibility.");
          if(!reason||reason.trim().length<5){setError("Record an official reason of at least five characters.");return;}
          setSaving(true);
          try{await apiClient("/matrimonial/"+loadedProfile.id+"/service-fee",{method:"PATCH",body:JSON.stringify({fee,reason,expectedUpdatedAt:loadedProfile.updatedAt})});window.location.reload()}
          catch(e:any){setError(e.message);setSaving(false)}
        }}>Revise service fee</button>}
        {Number(loadedProfile.feeAmount||0)>0&&<FeeWaiverPanel profileId={loadedProfile.id} role={String(role||"")} due={Math.max(0,Number(loadedProfile.feeAmount||0)-(["verified","received"].includes(loadedProfile.paymentStatus||"")?Number(loadedProfile.feeAmount||0):0))} />}
        {loadedProfile.feeAmount!==0&&!["verified","received"].includes(loadedProfile.paymentStatus||"")&&<p>Approval leaves the fee outstanding. Record the reason in official remarks. Finance must verify receipts separately.</p>}
      </div>}
      {loadedProfile&&!["self_service","guardian_service"].includes(String(loadedProfile.applicationSource))&&<LegacyConsentOffice key={loadedProfile.id+loadedProfile.updatedAt} profile={loadedProfile} canManage={role==="super_admin"&&!unsaved}/>}
      {loadedProfile && loadedProfile.status!=="approved" && <div style={{borderTop:"1px solid #e8e3da",paddingTop:12}}>
        <h3 style={{fontSize:17,color:GREEN}}>Approval checklist</h3>{!["self_service","guardian_service"].includes(String(loadedProfile.applicationSource))&&<div role="status" style={{background:"#fff6de",padding:12,borderRadius:8,marginBottom:10}}><strong>Legacy office/family case: consent reconciliation required</strong><p>Keep the original case ID and history. Verify the adult candidate’s own account and independent consent through the office reconciliation process. A checkbox, copied email, or changing the source is not sufficient; the existing case cannot be approved by bypassing this check.</p></div>}{["self_service","guardian_service"].includes(String(loadedProfile.applicationSource))?<p>Use the steps at the top of this page. The tools below do the same work one part at a time.</p>:<p>1. Confirm the adult candidate’s own recorded consent. 2. Complete official identity verification and save. 3. Enter decision remarks and approve. A reported office or representative checkbox is not independent consent.</p>}<a href="#case-verification" style={secondary}>Open verification section</a>
        {Array.isArray(loadedProfile.approvalBlockers) ? (loadedProfile.approvalBlockers.length
          ? <ul style={{paddingInlineStart:20,lineHeight:1.6}}>{loadedProfile.approvalBlockers.map((reason)=><li key={reason}>{reason}</li>)}</ul>
          : <p>Stored preliminary checks passed. Authorized officer review is still required.</p>)
          : <p>Approval checks unavailable. Reopen the record before continuing.</p>}
        {unsaved&&<p role="status">Save and review the changes first.</p>}
        <p role="status" style={{fontSize: 14,color:loadedProfile.approvalBlockers?.length?"#8a6500":GREEN}}>{!Array.isArray(loadedProfile.approvalBlockers)?"Approval checks unavailable.":loadedProfile.approvalBlockers.length?"Approval blocked: complete the listed checks.":unsaved?"Save changes before approval.":approvalNote.trim().length<5?"Enter at least five characters of decision remarks.":"Ready for an authorized officer’s decision."}</p>
        <label style={lbl} htmlFor="officialApprovalNote">Official decision remarks</label>
        <textarea id="officialApprovalNote" rows={2} maxLength={1500} style={input} value={approvalNote} onChange={e=>setApprovalNote(e.target.value)}/>
        {["admin","super_admin"].includes(String(role))&&loadedProfile.status==="pending"&&<div style={{border:"1px solid #dce6df",padding:12,borderRadius:8,marginTop:10}}>
          <strong style={{color:GREEN}}>Internal office processing · دفتری کارروائی</strong>
          <p role="status">{officeAccepted===true?"Accepted for office processing for this saved revision.":officeAccepted===false?"Office decision not yet recorded.":"Office decision status unavailable."}</p>
          <p>Accept for internal processing without marking identity verified, consent confirmed, fees paid or the profile approved for matching. Final approval remains separate.</p>
          <button type="button" style={secondary} disabled={officeBusy||saving||unsaved||officeAccepted!==false||!loadedProfile.updatedAt||approvalNote.trim().length<5} onClick={()=>void acceptOfficeProcessing()}>Accept for office processing · دفتری منظوری</button>
        </div>}
        <button type="button" style={{...primary,minHeight:44,marginTop:8,opacity:saving||unsaved||!loadedProfile.updatedAt||!Array.isArray(loadedProfile.approvalBlockers)||loadedProfile.approvalBlockers.length>0||approvalNote.trim().length<5?.5:1}} disabled={saving||unsaved||!loadedProfile.updatedAt||!Array.isArray(loadedProfile.approvalBlockers)||loadedProfile.approvalBlockers.length>0||approvalNote.trim().length<5} onClick={()=>void approveStored()}>Approve saved record · منظوری</button>
      </div>}
    </section>
    <details hidden={editing&&caseTab!=="profile"} style={{...card,marginBottom:14,padding:12}}><summary style={{fontSize:14,color:GREEN,fontWeight:700,cursor:"pointer"}}>Profile completeness · optional details</summary><ReadinessPanel readiness={readiness} title="Candidate Profile & Match Readiness"/></details>
    {error&&<div style={errorBox}>{error}</div>}{success&&<div style={successBox}><CheckCircle size={14} style={{verticalAlign:"-2px",marginRight:5}}/>{success}<div style={{marginTop:8}}><button onClick={()=>navigate("/admin/matrimonial")} style={secondary}>Return to Registry</button></div></div>}
    <form className="admin-mat-form" hidden={editing&&(caseTab==="review"||caseTab==="documents")} onSubmit={save} style={card}>
      <div hidden={editing&&caseTab!=="profile"}>
      {!editing&&<F label="Approved member number (optional, office-confirmed)"><input style={input} value={form.approvedMemberNo||""} maxLength={100} onChange={e=>set("approvedMemberNo",e.target.value)}/><p>Leave blank for the current non-member rate. The server validates approved membership before applying member pricing. The saved quote is retained on later edits.</p></F>}
      <div id="case-profile" style={{scrollMarginTop:16}}><Section title="Candidate & Consent"/></div><div className="admin-mat-grid" style={grid}>
        <F label="Managed For"><select style={input} value={form.relationToCandidate} onChange={e=>set("relationToCandidate",e.target.value)}>{RELATIONS.map(x=><option key={x}>{x}</option>)}</select></F>
        <F label="Candidate Name *"><input style={input} value={form.name} onChange={e=>set("name",e.target.value)}/></F>
        <F label="Gender"><select style={input} value={form.gender} onChange={e=>set("gender",e.target.value)}><option value="male">Male</option><option value="female">Female</option></select></F>
        <F label="Age *"><input type="number" min={18} max={80} style={input} value={form.age} onChange={e=>set("age",e.target.value)}/></F>
        <F label="Date of Birth (optional)"><input type="date" style={input} value={form.dateOfBirth} onChange={e=>set("dateOfBirth",e.target.value)}/></F>
        <F label="Height · قد (ft / in)"><HeightFeetInches value={form.heightCm} onChange={v=>set("heightCm",v)}/></F>
        <F label="Marital Status"><select style={input} value={form.maritalStatus} onChange={e=>set("maritalStatus",e.target.value)}>{MARITAL_STATUS_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></F>
        <F label="Private Contact *"><input style={input} value={form.contact} onChange={e=>set("contact",e.target.value)}/></F>
        <label style={checkBox}><input type="checkbox" checked={form.candidateConsent} onChange={e=>set("candidateConsent",e.target.checked)}/><span><strong>Candidate consent reported (not independently verified)</strong><br/><small>A representative or office checkbox does not establish independent consent.</small></span></label>
      </div>

      <LegalAssistanceRequest checked={form.legalAssistanceRequested ?? form.legalAssistanceExisting ?? false} onChange={v=>set("legalAssistanceRequested",v)}/>
      {loadedProfile?.profileData?.legalAssistanceRequested===true&&loadedProfile.profileData.legalRequest&&<div role="note" style={{border:"1px solid #e0c476",background:"#fff8e6",borderRadius:9,padding:14,margin:"0 0 14px",fontSize:16,lineHeight:1.65,color:"#3b3113",overflowWrap:"anywhere"}}><strong>Lawyer request from the candidate · وکیل کی درخواست</strong><br/>Needs: {LEGAL_TOPICS.find(t=>t.value===loadedProfile.profileData?.legalRequest?.topic)?.label||"Not stated"}<br/>Best time to call: {LEGAL_CALL_TIMES.find(t=>t.value===loadedProfile.profileData?.legalRequest?.callTime)?.label||"Not stated"}{loadedProfile.profileData.legalRequest.note&&<><br/>Note: {String(loadedProfile.profileData.legalRequest.note)}</>}<br/>This is a request for contact only, not permission to give the file to a lawyer.</div>}
      <details style={details}><summary style={summary}>Location, Education & Career · مقام، تعلیم اور پیشہ</summary><div className="admin-mat-grid" style={grid}>
        <F label="Country"><OtherChoice label="country" value={form.country} options={COUNTRIES} onChange={v=>set("country",v)} maxLength={100}/></F>
        <F label="Province / State">{form.country==="Pakistan"?<select style={input} value={form.province} onChange={e=>set("province",e.target.value)}>{PROVINCES.map(x=><option key={x}>{x}</option>)}</select>:<input style={input} value={form.province} onChange={e=>set("province",e.target.value)}/>}</F>
        <F label="City *">{form.country==="Pakistan"&&cities.length?<SearchPicker label="City" value={form.city} options={cities} onChange={v=>set("city",v)}/>:<input style={input} value={form.city} onChange={e=>set("city",e.target.value)}/>}</F>
        <F label="Nationality"><input style={input} value={form.nationality} onChange={e=>set("nationality",e.target.value)}/></F>
        <F label="Residence / Visa"><OtherChoice label="residenceStatus" value={form.residenceStatus} options={RESIDENCE_STATUS_OPTIONS} onChange={v=>set("residenceStatus",v)} maxLength={120}/></F>
        <F label="Education *"><OtherChoice label="education" value={form.education} options={EDUCATION_OPTIONS} onChange={v=>set("education",v)} maxLength={150}/></F>
        <F label="Profession *"><OtherChoice label="profession" value={form.profession} options={PROFESSION_OPTIONS} onChange={v=>set("profession",v)} maxLength={150}/></F>
        <F label="Employment Type"><OtherChoice label="employmentType" value={form.employmentType} options={EMPLOYMENT_TYPE_OPTIONS} onChange={v=>set("employmentType",v)} maxLength={120}/></F>
        <F label="Employer Type"><input style={input} placeholder="Government / Private / Own business" value={form.employerType} onChange={e=>set("employerType",e.target.value)}/></F>
        <F label="Income Band"><select style={input} value={form.incomeBand} onChange={e=>set("incomeBand",e.target.value)}>{INCOME_BANDS.map(x=><option key={x}>{x}</option>)}</select></F>
        <F label="Currency"><select style={input} value={form.currency} onChange={e=>set("currency",e.target.value)}>{["PKR","AED","SAR","QAR","OMR","BHD","KWD","GBP","USD","CAD","AUD","EUR"].map(x=><option key={x}>{x}</option>)}</select></F>
      </div>

      </details>
      <details style={details}><summary style={summary}>Family, Lifestyle & Compatibility · خاندان اور اضافی معلومات</summary><div className="admin-mat-grid" style={grid}>
        <F label="Family Setup"><select style={input} value={form.familySetup} onChange={e=>set("familySetup",e.target.value)}><option value="">Select</option>{FAMILY_SETUP_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></F>
        <F label="Sect (optional)"><select style={input} value={form.sect} onChange={e=>set("sect",e.target.value)}>{SECT_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></F>
        <F label="Languages"><input style={input} placeholder="Urdu, Punjabi, English" value={form.languages} onChange={e=>set("languages",e.target.value)}/></F>
        <F label="Hobbies"><input style={input} placeholder="Reading, sports, travel..." value={form.hobbies} onChange={e=>set("hobbies",e.target.value)}/></F>
        <TimelineField value={form.timelineValue} unit={form.timelineUnit} flexibility={form.timelineFlexibility} onValue={v=>set("timelineValue",v)} onUnit={v=>set("timelineUnit",v)} onFlexibility={v=>set("timelineFlexibility",v)}/>
        <F label="Relocation"><input style={input} placeholder="Within Pakistan / Gulf / Not open..." value={form.relocation} onChange={e=>set("relocation",e.target.value)}/></F>
        <div style={{gridColumn:"span 2"}}><F label="Family Notes"><textarea rows={3} style={input} value={form.familyNotes} onChange={e=>set("familyNotes",e.target.value)}/></F></div>
      </div>
      <div style={{marginTop:10}}><BehaviorQuestionnaire answers={form.behaviorAnswers} onChange={setBehavior} compact/></div>

      </details>
      <details style={details}><summary style={summary}>Partner Preferences · ترجیحات</summary><div className="admin-mat-grid" style={grid}>
        <Range title="Age" min={form.ageMin} max={form.ageMax} importance={form.ageImportance} onMin={(v:string)=>set("ageMin",v)} onMax={(v:string)=>set("ageMax",v)} onImp={(v:string)=>set("ageImportance",v)}/>
        <Range title="Height cm" min={form.heightMin} max={form.heightMax} importance={form.heightImportance} onMin={(v:string)=>set("heightMin",v)} onMax={(v:string)=>set("heightMax",v)} onImp={(v:string)=>set("heightImportance",v)}/>
      </div>
      <LayerField title="Education" value={form.educationPref} onChange={(c,v)=>setLayer("educationPref",c,v)}/><LayerField title="Profession" value={form.professionPref} onChange={(c,v)=>setLayer("professionPref",c,v)}/><LayerField title="Country" value={form.countryPref} onChange={(c,v)=>setLayer("countryPref",c,v)}/><LayerField title="City" value={form.cityPref} onChange={(c,v)=>setLayer("cityPref",c,v)}/>
      <details style={details}><summary style={summary}>More match criteria · مزید میچنگ شرائط</summary><LayerField title="Marital Status" value={form.maritalPref} onChange={(c,v)=>setLayer("maritalPref",c,v)}/><LayerField title="Family Setup" value={form.familyPref} onChange={(c,v)=>setLayer("familyPref",c,v)}/><LayerField title="Residence" value={form.residencePref} onChange={(c,v)=>setLayer("residencePref",c,v)}/><LayerField title="Relocation" value={form.relocationPref} onChange={(c,v)=>setLayer("relocationPref",c,v)}/><div className="admin-mat-grid" style={grid}><F label="Minimum Monthly Income"><input style={input} value={form.incomeMinimum} onChange={e=>set("incomeMinimum",e.target.value.replace(/[^0-9]/g,""))}/></F><F label="Income Importance"><select style={input} value={form.incomeImportance} onChange={e=>set("incomeImportance",e.target.value)}>{IMPORTANCE_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></F></div></details>
      <F label="Other Partner Expectations"><textarea rows={3} style={input} value={form.partnerNotes} onChange={e=>set("partnerNotes",e.target.value)}/></F>

      </details>
      <details style={details}><summary style={summary}>Optional family details · صرف داخلی ریکارڈ</summary>
      <div className="admin-mat-grid" style={grid}>
        {["Home district / آبائی ضلع","Degree & specialisation","Father’s occupation","Mother’s occupation","Brothers","Sisters","Married siblings","Work after marriage","Children or dependants (no names)"].map(label=>
          <F key={label} label={label}><input style={input} maxLength={100} value={form.household[label]||""} onChange={e=>set("household",{...form.household,[label]:e.target.value})}/></F>)}
      </div>
      </details>
      <details style={details}><summary style={summary}>Privacy & permissions · رازداری اور اجازت</summary>
      <label style={{display:"block",padding:14,background:"#eff7f2",marginBottom:12}}>
        <input type="checkbox" checked={form.privateIntro} onChange={e=>set("privateIntro",e.target.checked)}/> Record permission for automatic invitations between verified, linked adult profiles. Both sides must opt in. The desk receives status alerts only. No automatic name, phone or photo release.
        <div lang="ur" dir="rtl">امیدوار کی اجازت کے بعد منتخب کریں۔ ای میل کا پتہ ہر رشتے کے لیے دونوں کی الگ اجازت کے بعد نظر آئے گا۔ نجی نوٹ میں شناختی معلومات نہ لکھیں۔</div>
      </label>
      <p>Separate consent to share a summary (code, gender, age, education, profession, marital status and permitted city/height)</p>
      <label><input type="checkbox" checked={form.shareGroup} onChange={e=>set("shareGroup",e.target.checked)}/> WhatsApp groups · واٹس ایپ گروپس</label><br/>
      <label><input type="checkbox" checked={form.shareInstitution} onChange={e=>set("shareInstitution",e.target.checked)}/> Institutions · ادارے</label>
      <br/><label><input type="checkbox" checked={form.shareAgeRange} onChange={e=>set("shareAgeRange",e.target.checked)}/> Include preferred age range · مطلوبہ عمر کی اشاعت کی اجازت</label>
      </details>
      </div><div hidden={editing&&caseTab!=="verification"}>
      <div id="case-verification" style={{scrollMarginTop:16}}><Section title="Privacy, media & verification"/></div><div className="admin-mat-grid" style={grid}>
        <F label="Photo Privacy"><select style={input} value={form.photoVisibility} onChange={e=>set("photoVisibility",e.target.value)}>{PHOTO_PRIVACY_OPTIONS.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></F>
        <F label="Contact Privacy"><select style={input} value={form.contactVisibility} onChange={e=>set("contactVisibility",e.target.value)}>{CONTACT_PRIVACY_OPTIONS.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></F>
        <UploadBox title="Candidate Photo" value={form.photoUrl} loading={Boolean(uploading.photoUrl)} accept="image/*" onChange={upload("photoUrl")} image/>
        <UploadBox title="Payment Receipt / Proof" value={form.paymentProofUrl} loading={Boolean(uploading.paymentProofUrl)} accept="image/*,.pdf,application/pdf" onChange={upload("paymentProofUrl")}/>
        <F label="Review disposition (save changes)"><select style={input} value={form.status} onChange={e=>set("status",e.target.value)}><option value="pending">Pending Review / Return for correction</option>{loadedProfile?.status==="approved"&&<option value="approved">Retain existing approval</option>}<option value="rejected">Rejected</option></select>{editing&&<p><a href="#case-approval">Approve saved record above</a></p>}</F>
        <F label="Verification"><select style={input} value={form.verificationStatus} onChange={e=>set("verificationStatus",e.target.value)}>{!["unverified","pending","identity_checked","committee_verified","unable_to_verify","rejected"].includes(form.verificationStatus)&&<option value={form.verificationStatus}>Historical: {form.verificationStatus}</option>}<option value="unverified">Unverified · غیر تصدیق شدہ</option><option value="pending">Under Verification · زیر تصدیق</option><option value="identity_checked">Identity Checked</option><option value="committee_verified">Committee Verified</option><option value="unable_to_verify">Unable to Verify</option><option value="rejected">Rejected</option></select></F>
        <label style={checkBox}><input type="checkbox" checked={form.showOnPortal} disabled={!form.showOnPortal&&form.status!=="approved"} onChange={e=>set("showOnPortal",e.target.checked)}/><span><strong>Enable for private matching</strong><br/><small>Never means public name/photo display.</small></span></label>
        <label style={checkBox}><input type="checkbox" checked={form.isFeatured} onChange={e=>set("isFeatured",e.target.checked)}/><span><strong>Priority / Featured</strong><br/><small>Used only in private ranking.</small></span></label>
        <div style={{gridColumn:"span 2"}}><F label="Admin / Manager Note (new remarks required for verification changes)"><textarea rows={3} style={input} value={form.adminNote} onChange={e=>set("adminNote",e.target.value)}/></F></div>
      </div>
      <p>شناختی کارڈ صرف پروفائل محفوظ کرنے کے بعد Office File میں جمع کریں۔</p>
      <MultiImageUpload label="Private Supporting Documents / Additional Photos" images={form.additionalPhotos} onChange={imgs=>set("additionalPhotos",imgs)}/>
      <div style={{background:"#eef6ff",border:"1px solid #cfe4fb",borderRadius:9,padding:11,color:"#315f7d",fontSize: 14,lineHeight:1.7,marginTop:16}}><ShieldCheck size={13} style={{verticalAlign:"-2px",marginRight:4}}/>Timeline and behavior answers improve matching but do not replace family judgment, verification or consent. Finance payment verification remains separate.</div>
      </div><div style={{position:"sticky",bottom:0,background:"white",borderTop:"1px solid #d8e1da",padding:"12px 0",display:"flex",justifyContent:"flex-end",gap:8,marginTop:20,flexWrap:"wrap"}}>{editing&&<a href="#case-approval" style={secondary}>Review approval status</a>}<Link to="/admin/matrimonial" style={{...secondary,textDecoration:"none"}}>Cancel</Link><button type="submit" disabled={saving||Object.values(uploading).some(Boolean)} style={{...primary,opacity:saving?.6:1}}>{saving?<><Loader2 size={13} className="spin"/>Saving...</>:<><Save size={13}/>Save Candidate Profile</>}</button></div>
    </form>
  </div><style>{`@keyframes spin{to{transform:rotate(360deg)}}.spin{animation:spin .9s linear infinite}.admin-mat-form[hidden],.admin-mat-form [hidden],#case-approval[hidden]{display:none!important}.case-nav a:focus-visible,.admin-mat-form button:focus-visible{outline:3px solid #c8a04a;outline-offset:2px}@media(max-width:760px){.admin-mat-grid,.layer-grid,.timeline-grid,.readiness-grid{grid-template-columns:1fr!important}.admin-mat-grid>[style*="span 2"]{grid-column:span 1!important}.admin-mat-form{padding:16px!important}.admin-mat-form input,.admin-mat-form select,.admin-mat-form textarea{font-size:16px!important;min-height:44px!important}.admin-mat-form label,.admin-mat-form strong,.admin-mat-form small,.admin-mat-form summary{font-size:13px!important;line-height:1.5!important}.admin-mat-form button,.admin-mat-form a{font-size:14px!important;min-height:44px!important}.admin-mat-form h3{font-size:19px!important}.admin-mat-form [style*="width:160"]{width:100%!important}}`}</style></div>;
}

function Section({title}:{title:string}) { return <h3 style={{color:GREEN,fontFamily:"'Playfair Display', serif",fontSize:17,borderBottom:"1px solid #eee",paddingBottom:8,margin:"25px 0 13px"}}>{title}</h3>; }
function F({label,children}:{label:string;children:React.ReactNode}) { return <div><label style={lbl}>{label}</label>{children}</div>; }
function Range({title,min,max,importance,onMin,onMax,onImp}:any) { return <div style={box}><strong style={{color:GREEN,fontSize: 14}}>{title}</strong><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginTop:6}}><input style={input} placeholder="Min" value={min} onChange={e=>onMin(e.target.value.replace(/[^0-9]/g,""))}/><input style={input} placeholder="Max" value={max} onChange={e=>onMax(e.target.value.replace(/[^0-9]/g,""))}/></div><select style={{...input,marginTop:6}} value={importance} onChange={e=>onImp(e.target.value)}>{IMPORTANCE_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></div>; }
function LayerField({title,value,onChange}:{title:string;value:Layer;onChange:(k:keyof Layer,v:string)=>void}) { return <div style={{...box,marginBottom:8}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong style={{color:GREEN,fontSize: 14}}>{title}</strong><select style={{...input,width:160}} value={value.importance} onChange={e=>onChange("importance",e.target.value)}>{IMPORTANCE_OPTIONS.map(x=><option key={x}>{x}</option>)}</select></div><div className="layer-grid" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginTop:7}}><input style={input} placeholder="Primary · پہلی ترجیح" value={value.primary} onChange={e=>onChange("primary",e.target.value)}/><input style={input} placeholder="Secondary · دوسری ترجیح" value={value.secondary} onChange={e=>onChange("secondary",e.target.value)}/><input style={input} placeholder="Acceptable · قابلِ قبول" value={value.acceptable} onChange={e=>onChange("acceptable",e.target.value)}/></div></div>; }
function UploadBox({title,value,loading,accept,onChange,image=false}:any) { return <div><label style={lbl}>{title}</label><label style={{minHeight:100,border:`2px dashed ${value?GOLD:"#ccd8cf"}`,borderRadius:8,display:"grid",placeItems:"center",cursor:"pointer",background:value?"#fff9ef":"#fafbf9",padding:8,textAlign:"center"}}>{loading?<Loader2 className="spin"/>:value?(image?<img src={value} alt="Private candidate" style={{maxHeight:85,maxWidth:"100%",objectFit:"contain"}}/>:<div style={{color:GREEN,fontWeight:800,fontSize: 14}}><FileCheck2 size={18}/><div>File uploaded · click to replace</div></div>):<div style={{color:"#3d4c44",fontSize: 14}}><Upload size={18}/><div>Click to upload</div></div>}<input type="file" accept={accept} style={{display:"none"}} onChange={onChange}/></label></div>; }

const input:React.CSSProperties = {width:"100%",boxSizing:"border-box",border:"1px solid #d8e1da",borderRadius:7,padding:"11px 12px",fontSize:15,minHeight:44,background:"white"};
const lbl:React.CSSProperties = {display:"block",color:GREEN,fontSize: 14,fontWeight:800,marginBottom:6};
const grid:React.CSSProperties = {display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10};
const card:React.CSSProperties = {background:"white",border:"1px solid #e8e3da",borderRadius:14,padding:25,boxShadow:"0 5px 22px rgba(0,0,0,.05)"};
const box:React.CSSProperties = {border:"1px solid #ece7de",borderRadius:9,padding:10};
const checkBox:React.CSSProperties = {display:"flex",gap:8,alignItems:"flex-start",border:"1px solid #e4e9e5",borderRadius:8,padding:9,color:"#4b5563",fontSize: 14};
const primary:React.CSSProperties = {display:"inline-flex",alignItems:"center",gap:5,background:GREEN,color:"white",border:0,borderRadius:7,padding:"10px 14px",fontWeight:800,fontSize:14,minHeight:44,boxSizing:"border-box",cursor:"pointer"};
const secondary:React.CSSProperties = {...primary,background:"white",color:GREEN,border:"1px solid #d5ded8"};
const errorBox:React.CSSProperties = {background:"#fee2e2",color:"#b91c1c",borderRadius:8,padding:11,marginBottom:12,fontSize: 14};
const successBox:React.CSSProperties = {background:"#dcfce7",color:"#166534",borderRadius:8,padding:11,marginBottom:12,fontSize: 14};
const details:React.CSSProperties = {border:"1px solid #e8e3da",borderRadius:9,padding:"0 10px",marginBottom:9};
const summary:React.CSSProperties = {padding:"10px 0",cursor:"pointer",color:GREEN,fontWeight:800,fontSize: 14};

type MailOutcome={kind:string;version:string;recipient:string;configured:boolean;at:string;sent:boolean};
function CaseNotifications({id,canRetry}:{id:string;canRetry:boolean}){
  const [items,setItems]=useState<MailOutcome[]>([]),[message,report]=useState(""),[busy,setBusy]=useState(false);
  const path="/matrimonial/"+encodeURIComponent(id)+"/notices";
  useEffect(()=>{
    let live=true;
    apiClient<MailOutcome[]>(path).then(data=>{if(live)setItems(data)}).catch(()=>{if(live)report("Email history unavailable")});
    return ()=>{live=false};
  },[path]);
  async function retry(item:MailOutcome){
    if(!window.confirm("Retry the failed email to "+item.recipient+"?"))return;
    setBusy(true);
    try{
      const updated=await apiClient<MailOutcome>(path,{method:"POST",body:JSON.stringify({version:item.version,kind:item.kind})});
      setItems(list=>list.map(n=>n.version===item.version?updated:n));
      report(updated.sent?"Accepted by email server.":"Email not accepted. Check mail configuration.");
    }catch(e:any){report(e.message||"Retry failed. Refresh to check status.")}
    finally{setBusy(false)}
  }
  return <details style={{padding:12,border:"1px solid #ddd"}}>
    <summary>Email status · ای میل کی صورتحال</summary>
    {!items.length&&<p>No recorded outcome</p>}
    {items.map(n=><p key={n.version}>{n.recipient} · {new Date(n.at).toLocaleString()} · {n.sent?"SMTP accepted":!n.configured?"Recipient not configured":"Failed"}
      {canRetry&&!n.sent&&<button type="button" disabled={busy} onClick={()=>retry(n)}>Retry email</button>}</p>)}
    <p role="status">{message}</p>
  </details>;
}
