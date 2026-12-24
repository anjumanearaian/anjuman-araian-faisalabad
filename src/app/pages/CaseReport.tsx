import {useState} from "react";
import {Link} from "react-router";
import {apiClient} from "../lib/apiClient";
import {VerificationRegistry} from "../components/admin/VerificationRegistry";
import {LawyerDirectory} from "../components/admin/LawyerDirectory";
import {OfficePdfExport} from "../components/admin/OfficePdfExport";
import {useAdmin} from "../context/AdminContext";
type Case={lawyer?:string;id:string;code:string;source:string;active:boolean;approved:boolean;enabled:boolean;ready:boolean;pct:number;fee:number;paid:number;payment:string;verificationStatus?:string;verificationLabel?:{version:string;label:{id:string;canonical:string;en:string;ur:string;order:number;active:boolean}}|null;legalAssistanceRequested?:boolean;legalReview?:{version:string;state:string}|null;missing:string[];last?:{version:string;nextStep:string;outcome:string;due:string}};
type Report={cases:Case[];drafts:number;advanceFee?:{mandatory:boolean;stage:string};pairs:{id:string;a:string;b:string;score:number;status:string;connection:string;event:string;reason:string}[]};
const labels=(s:string)=>s.replace(/_/g," ");
const button={background:"#12492e",color:"white",padding:"8px 12px",borderRadius:6};
export function CaseReport(){
 const {role}=useAdmin();
 const [data,set]=useState<Report>(),[selected,select]=useState<Case>(),[error,msg]=useState(""),[busy,lock]=useState(false);
 const [outcome,choose]=useState("follow_up"),[filter,show]=useState("all");
 const [legalCase,setLegalCase]=useState<Case>();
 const [legalState,setLegalState]=useState("");
 async function refresh(){
   lock(true);msg("");select(undefined);setLegalCase(undefined);set(undefined);
   try{set(await apiClient<Report>("/matrimonial/case-report",{cache:"no-store"}));}catch{msg("Report unavailable. Check access and migrations.");}finally{lock(false);}
 }
 const follow=outcome==="follow_up",today=new Date(Date.now()+18000000).toISOString().slice(0,10);
 async function save(form:HTMLFormElement){
   if(!selected||busy)return;
   if(!follow&&!confirm("Close this profile and all its open introductions? The other profile will not be closed."))return;
   const values=new FormData(form);
   lock(true);msg("");
   try{
    await apiClient("/matrimonial/"+selected.id+"/reviews",{method:"POST",body:JSON.stringify({outcome,nextStep:follow?values.get("step"):"closed",nextDate:follow?values.get("date"):"",evidence:values.get("ref"),version:selected.last?.version||"",authorised:true,debtOverride:values.has("debtOverride"),overrideReason:String(values.get("overrideReason")||""),minutes:{channel:String(values.get("channel")||"office"),summary:String(values.get("summary")||""),decision:String(values.get("decision")||""),followUp:String(values.get("followUp")||"")}})});
    await refresh();
   }catch(e:any){msg(e?.message||"Review not saved. Check date, document ID and current case status.");}finally{lock(false);}
 }
 async function saveLegal(form:HTMLFormElement){
   if(!legalCase||busy)return;
   const values=new FormData(form);lock(true);msg("");
   try{
     await apiClient("/matrimonial/"+legalCase.id+"/reviews",{method:"POST",body:JSON.stringify({action:"legal_service_review",state:legalState,version:legalCase.legalReview?.version||"",officeReference:String(values.get("officeReference")||""),independentlyConfirmed:values.get("confirmed")==="on"})});
     await refresh();
   }catch(e:any){msg(e?.message||"Legal-service review not saved.");}finally{lock(false);}
 }
 const rows=data?.cases||[],due=(c:Case)=>c.active&&c.last?.due&&c.last.due<=today;
 const legalRequests=rows.filter(c=>c.active&&c.legalAssistanceRequested===true).length;
 const financeReview=rows.filter(c=>c.paid<c.fee).length;
 const totals=[["Profiles",rows.length],["Incomplete drafts",data?.drafts],["Approved",rows.filter(c=>c.approved).length],["100% score",rows.filter(c=>c.pct===100).length],["Active",rows.filter(c=>c.active).length],["Ready by checklist",rows.filter(c=>c.ready).length],["Due",rows.filter(due).length],["Inactive",rows.filter(c=>!c.active).length],["Confirmed marriage reports (profiles)",rows.filter(c=>c.last?.outcome==="married_confirmed").length],["Free files (no payment needed)",rows.filter(c=>c.fee===0).length],["Introduction records",data?.pairs.length]];
 return <section style={{background:"white",padding:14,borderRadius:12,marginBottom:16,fontSize:14}}>
 <button type="button" style={button} disabled={busy} onClick={refresh}>{data?"Refresh report":"Case register & closure report"}</button>
 {error&&<p role="alert">{error}</p>}
 {data&&<>
 <button type="button" style={{...button,margin:6}} onClick={()=>{
   const w=window.open("","_blank");if(!w){msg("Allow the report window to print.");return;}
   w.opener=null;w.document.title="Matrimonial service | Committee summary";
   const add=(tag:string,s:string)=>{const e=w.document.createElement(tag);e.textContent=s;w.document.body.append(e)};
   w.document.body.style.cssText="font:16px/1.6 Arial;color:#164933;padding:32px";
   add("h1","Anjuman-e-Araian Faisalabad");add("h2","Matrimonial service · "+today+" PKT");
   totals.forEach(([k,v])=>add("p",k+" · "+v));
   add("p","All entries including possible tests. Drafts overlap profiles. Counts refer to profiles, not unique households or weddings. No personal details.");w.print();
 }}>Print committee summary</button>
 {data.advanceFee&&<p>Approved advance collection: <strong>{data.advanceFee.mandatory?"ON":"OFF"}</strong> · {labels(data.advanceFee.stage)}. Intake, payment review, consent and closure are not blocked.</p>}
 <p>Confidential · {today} PKT · All records, including any test entries. Drafts may overlap profiles. A connection is not confirmation of marriage.</p>
 <div style={{display:"flex",flexWrap:"wrap",gap:12}}>{totals.map(([k,v])=><span style={{background:"#f0f6ec",padding:8}} key={k}>{k} <b>{v}</b></span>)}</div>
 <div style={{display:"flex",flexWrap:"wrap",gap:10,margin:"12px 0"}}><button type="button" style={{...button,minHeight:44}} onClick={()=>show("legal_requested")}>Legal assistance requests · {legalRequests}</button><button type="button" style={{...button,minHeight:44}} onClick={()=>show("finance_review")}>Finance review required · {financeReview}</button></div>
 <VerificationRegistry cases={rows} onSaved={()=>{void refresh()}}/>
 {["admin","super_admin"].includes(String(role))&&<LawyerDirectory/>}
 <OfficePdfExport/>
 <p style={{fontSize:12}}>Office-only intake counts. A legal request is not a referral or permission to share data. A payment status is not a ledger balance.</p>
 <label>Queue <select value={filter} onChange={e=>show(e.target.value)}>{["all","active","missing","ready","due","inactive","legal_requested","finance_review","free"].map(f=><option key={f} value={f}>{labels(f)}</option>)}</select></label>
 <div style={{overflowX:"auto",maxHeight:380}}><table style={{width:"100%",textAlign:"left",borderSpacing:10,borderCollapse:"separate"}}><thead><tr>{["Office file","Score","Fee / status","Outstanding checks","Next action or outcome","Review"].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{rows.filter(c=>filter==="all"||(filter==="legal_requested"?c.active&&c.legalAssistanceRequested===true:filter==="finance_review"?c.paid<c.fee:filter==="free"?c.fee===0:filter==="due"?due(c):filter==="missing"?c.active&&c.missing.length:filter==="inactive"?!c.active:filter==="active"?c.active:c.ready)).map(c=><tr key={c.id}>
 <td><Link to={"/admin/matrimonial/print/"+c.id}><u>{c.code}</u></Link><br/>{c.source}</td><td>{c.pct??"—"}%</td><td>PKR {c.fee} · {c.payment}<br/>Paid {c.paid} · Due {c.fee-c.paid}{c.active&&!["received","verified","recorded"].includes(c.payment)&&<div><Link to={"/admin/finance?matrimonialCaseId="+encodeURIComponent(c.id)}>Finance cash intake (authorized roles)</Link></div>}</td><td>{c.verificationStatus&&<div>Canonical verification: {labels(c.verificationStatus)}{c.verificationLabel?.label&&<div>{c.verificationLabel.label.canonical===c.verificationStatus?"Office label":"Historical label"}: {c.verificationLabel.label.en} / <span lang="ur" dir="rtl">{c.verificationLabel.label.ur}</span></div>}</div>}{c.missing.join(", ")||"Checklist clear"}{c.active&&!c.enabled?" · Matching off":""}{(c.legalAssistanceRequested===true||c.legalReview)?<><br/><strong>Legal assistance: {labels(c.legalReview?.state||"requested")}</strong>{!c.legalAssistanceRequested&&" · Request withdrawn"}</>:null}</td>
 <td>{!c.active?labels(c.last?.outcome||"inactive_review_history"):c.last?labels(c.last.nextStep)+" "+c.last.due:c.missing[0]||(!c.enabled?"Review visibility":"Review matches")}</td>
 <td>{c.active&&<button style={button} onClick={()=>{select(c);setLegalCase(undefined);choose("follow_up")}}>Review</button>}{(c.legalAssistanceRequested===true||c.legalReview)&&<div>{c.active&&<Link to={"/admin/matrimonial/edit/"+c.id}>Open private intake</Link>}<br/><button type="button" style={button} onClick={()=>{setLegalCase(c);setLegalState("");select(undefined)}}>Legal service review</button></div>}</td></tr>)}</tbody></table></div>
 {legalCase&&<form key={"legal-"+legalCase.id} style={{display:"grid",gap:10,padding:14,border:"1px solid #ddd"}} onSubmit={e=>{e.preventDefault();void saveLegal(e.currentTarget)}}>
 <b>{legalCase.code} · Legal service administrative tracking</b>
 <p>Current: {legalCase.lawyer?"Contact-only consent for "+legalCase.lawyer+" · ":"No current named consent · "}{labels(legalCase.legalReview?.state||"requested")}. This records office follow-up only. It does not assign a lawyer, authorize disclosure, or transmit documents.</p>
 <label>Next status <select required value={legalState} onChange={e=>setLegalState(e.target.value)}><option value="">Choose status</option>{["consent_pending","contact_confirmed","in_progress","completed","declined","closed"].map(s=><option value={s} key={s}>{labels(s)}</option>)}</select></label>
 <label>Office evidence reference only (no names, phone numbers, CNIC or case details)<input name="officeReference" required minLength={3} maxLength={60}/></label>
 <label><input type="checkbox" name="confirmed"/> Independent contact or progress confirmed by the adult applicant; no documents shared through this system.</label>
 <button type="submit" disabled={busy} style={button}>Save legal service review</button><button type="button" style={button} onClick={()=>setLegalCase(undefined)}>Cancel</button>
 </form>}
 {selected&&<form key={selected.id} style={{display:"grid",gap:10,border:"1px solid #ddd",padding:14}} onSubmit={e=>{e.preventDefault();void save(e.currentTarget)}}>
 <b>{selected.code} · Record a follow-up or close this file</b>
 <select aria-label="Outcome" value={outcome} onChange={e=>choose(e.target.value)}>{["follow_up","withdrawn","no_suitable_match","married_reported","privacy_request","other","undisclosed"].map(v=><option value={v} key={v}>{labels(v)}</option>)}</select>
 {follow&&<><select name="step" aria-label="Next action">{["check_documents","verify_payment","obtain_consent","review_preferences","contact_candidate","review_introduction","confirm_outcome"].map(v=><option key={v} value={v}>{labels(v)}</option>)}</select><input type="date" required name="date" min={today} aria-label="Due date"/></>}
 {!follow&&role==="super_admin"&&<fieldset><legend>Outstanding balance</legend><label><input name="debtOverride" type="checkbox"/> Close with debt retained for Finance</label><input name="overrideReason" placeholder="Reason for exceptional closure" maxLength={200}/></fieldset>}
 <label>Office reference only · no names or CNIC numbers <input name="ref" maxLength={60} required={!follow} style={{border:"1px solid #888"}}/></label>
 <label>Review channel / ذریعہ <select name="channel"><option value="office">Office</option><option value="telephone">Telephone</option><option value="portal">Portal</option><option value="other">Other</option></select></label>
 <details><summary>Detailed minutes / تفصیلی کارروائی (optional)</summary><p>Use office references, not identity numbers, phone numbers or email addresses. Internal record only.</p><label>Summary / خلاصہ<textarea name="summary" maxLength={600} rows={3}/></label><label>Decision / فیصلہ<textarea name="decision" maxLength={600} rows={3}/></label><label>Follow-up / آئندہ کارروائی<textarea name="followUp" maxLength={600} rows={3}/></label></details>
 <label><input type="checkbox" required/> I checked the authority for this action and the recorded evidence. A reported outcome is not a confirmed outcome.</label>
 <button disabled={busy} style={button}>{follow?"Save follow-up":"Close this file"}</button></form>}
 <h3>Introduction history · {data.pairs.length}</h3>
 {data.pairs.map(p=><p key={p.id}>{p.a} ↔ {p.b} · {p.score??"—"}% · {p.status} · {p.connection||"No recorded connection"} · {p.event||""} {p.reason||""}</p>)}
 </>}
 </section>;
}
