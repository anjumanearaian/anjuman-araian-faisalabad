import {useState,useEffect} from "react";
import {apiClient} from "../../lib/apiClient";
type Stage="document_review"|"office_processing"|"contact_closure";
type Rates={version:string;member:number;nonMember:number;mandatoryAdvance:boolean;advanceStage:Stage;freeUntil?:string|null;freeScope?:"members"|"all";freeNow?:boolean};
type State={available:boolean;active:Rates;pending:null|{id:string;member:number;nonMember:number;freeUntil?:string|null;freeScope?:"members"|"all";mandatoryAdvance:boolean;advanceStage:Stage;reason:string;baseVersion:string;canApprove?:boolean;approvalBlocker?:string|null;requiresSingleOfficerReason?:boolean};singleSuperAdminMode?:boolean};
const endpoint="/finance/payment-submissions";
export function MatrimonialFeePolicy(){
 const [state,setState]=useState<State|null>(null),[member,setMember]=useState(""),[nonMember,setNonMember]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[formMsg,setFormMsg]=useState("");
 const [mandatory,setMandatory]=useState(false),[stage,setStage]=useState<Stage>("office_processing"),[freeUntil,setFreeUntil]=useState(""),[freeScope,setFreeScope]=useState<"members"|"all">("members");
 const today=new Date(Date.now()+18000000).toISOString().slice(0,10);
 const fmt=(d?:string|null)=>d?new Date(d+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}):"";
 const money=(n:number)=>n===0?"FREE":"PKR "+n.toLocaleString("en-PK");
 function accept(s:State){setMandatory(s.active.mandatoryAdvance);setStage(s.active.advanceStage);setState(s);setMember(String(s.active.member));setNonMember(String(s.active.nonMember));setFreeUntil(s.active.freeNow&&s.active.freeUntil?s.active.freeUntil:"");setFreeScope(s.active.freeNow&&s.active.freeScope==="all"?"all":"members");setReason("");}
 async function read(){setBusy(true);setError("");try{accept(await apiClient<State>(endpoint+"?view=matrimonial_fee_policy",{cache:"no-store"}));}catch(e:any){setError(e?.message||"Fee policy unavailable.");}finally{setBusy(false);}}
 useEffect(()=>{void read()},[]);
 async function send(payload:Record<string,unknown>){setBusy(true);setError("");setFormMsg("");try{accept(await apiClient<State>(endpoint,{method:"POST",body:JSON.stringify(payload)}));setFormMsg(payload.action==="matrimonial_fee_propose"?"✓ Proposal saved. It now waits for approval by a different officer (Finance Secretary) — see “Pending approval” below.":"✓ Approved. The new rates are active for new cases.");}catch(e:any){const m=e?.message||"Policy request failed. Reload.";setError(m);setFormMsg("✗ Not saved: "+m);}finally{setBusy(false);}}
 return <section style={{border:"1px solid #d8e5dc",padding:14,borderRadius:9,marginBottom:14}}>
 <h3 style={{color:"#174a35",marginTop:0}}>New case fee schedule / نئی فیس کی منظوری</h3>
 <p>Changes apply to future quotes only, never existing cases or receipts. Set any whole-rupee rate; <b>0 makes the service free</b>. An optional <b>free period</b> makes new applications free until the chosen date (Pakistan time) — for <b>Anjuman members only</b> or for everyone, as you choose; after it, the member and non-member rates below apply automatically. Rates can be raised or lowered later by a new approved proposal. Case-specific revisions are made on each case and can never go below money already received. The advance switch controls office review scheduling only.</p>
 {state?.active.freeNow&&<p role="status" style={{background:"#ecf8ef",padding:10,borderRadius:6,color:"#174a35",fontWeight:700}}>Free period active until {fmt(state.active.freeUntil)} for {state.active.freeScope==="members"?"Anjuman members only (non-members pay their rate)":"all new applications"} · مفت مدت جاری ہے</p>}
 <button type="button" disabled={busy} onClick={()=>void read()} style={button}>{state?"Refresh approved rates":"Load approved rates"}</button>
 {error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
 {state&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:10,margin:"12px 0"}}>{[["Current member rate",state.active.member],["Current non-member rate",state.active.nonMember]].map(([label,value])=><div key={label} style={{background:"#f3f7f4",padding:12,borderRadius:8}}><small>{label}</small><div style={{fontSize:21,fontWeight:800,color:"#174a35"}}>{money(Number(value))}</div></div>)}</div>{state.singleSuperAdminMode&&<p>Central Super Admin mode: you may review your own proposal with an explicit recorded reason. Existing quotes and receipts remain unchanged.</p>}
 {!state.available?<p role="alert">Fee policy store unavailable. Baseline rates remain active; configuration is disabled.</p>:<>
 <form noValidate onSubmit={e=>{e.preventDefault();const problem=member===""||nonMember===""?"Enter both rates (0 = free).":reason.trim().length<5?"Write the official reason (at least 5 characters) — it is kept in the audit record.":freeUntil&&freeUntil<today?"The free period end date cannot be in the past.":"";if(problem){setFormMsg("✗ "+problem);return;}void send({action:"matrimonial_fee_propose",member:Number(member),nonMember:Number(nonMember),freeUntil:freeUntil||null,freeScope,mandatoryAdvance:mandatory,advanceStage:stage,reason,baseVersion:state.active.version})}} style={{display:"grid",gap:10,maxWidth:600}}>
 <label>Member rate (PKR, 0 = free)<input required type="number" min={0} max={1000000000} step={1} value={member} onChange={e=>setMember(e.target.value)} style={input}/></label>
 <label>Non-member rate (PKR, 0 = free)<input required type="number" min={0} max={1000000000} step={1} value={nonMember} onChange={e=>setNonMember(e.target.value)} style={input}/></label>
 <label>Free period ends on (optional) · مفت مدت کی آخری تاریخ<input type="date" min={today} value={freeUntil} onChange={e=>setFreeUntil(e.target.value)} style={input}/></label>
 {freeUntil&&<fieldset style={{border:"1px solid #d6e6dc",borderRadius:10,padding:"10px 14px"}}><legend style={{fontWeight:700,color:"#174a35"}}>Who is free during this period? · یہ رعایت کس کے لیے ہے؟</legend>
  <label style={{display:"flex",gap:8,alignItems:"flex-start",padding:"6px 0"}}><input type="radio" name="freeScope" checked={freeScope==="members"} onChange={()=>setFreeScope("members")} style={{marginTop:5}}/><span><b>Anjuman members only (recommended)</b> — approved members apply free from their member portal. Non-members still register and complete everything; they pay {money(Number(nonMember)||0)} before contacts are shared and the file is closed.</span></label>
  <label style={{display:"flex",gap:8,alignItems:"flex-start",padding:"6px 0"}}><input type="radio" name="freeScope" checked={freeScope==="all"} onChange={()=>setFreeScope("all")} style={{marginTop:5}}/><span><b>Everyone</b> — members and non-members are both free until this date.</span></label>
 </fieldset>}
 {freeUntil&&<button type="button" onClick={()=>setFreeUntil("")} style={{...button,background:"#6b7280"}}>Remove free period</button>}
 <div style={{background:"#f0f7f3",border:"1px solid #d6e6dc",borderRadius:10,padding:14,fontSize:15,lineHeight:1.6}}>
  <strong>How the fee works</strong>
  <ol style={{margin:"6px 0 0",paddingLeft:20}}>
   <li><strong>Rates:</strong> the member and non-member rates below are the fee quoted to each new case (0 = free).</li>
   <li><strong>Free period:</strong> optional — until that date new applications are quoted 0, either for <b>Anjuman members only</b> (non-members still pay) or for everyone; after it, the rates apply automatically.</li>
   <li><strong>Compulsory switch:</strong> when ON, payment must be verified by Finance at the stage you choose. When OFF, the fee is still quoted and recorded but nothing waits for it.</li>
   <li><strong>Recommended stage — “Before contacts are shared and the file is closed”:</strong> registration, documents, review and matching all continue free; contact details are released and the file is closed only after Finance verifies the payment.</li>
   <li><strong>Waiver:</strong> a single case can be made free only with the two-person waiver on that case (Super Admin + Finance).</li>
   <li>Every change here is a proposal that a <em>different</em> authorised officer must approve.</li>
  </ol>
 </div>
 <label style={{fontWeight:700}}><input type="checkbox" checked={mandatory} onChange={e=>setMandatory(e.target.checked)}/> Fee is compulsory · فیس لازمی ہے — Finance must verify payment at the stage selected below.</label>
 <label>Applicable stage<select style={input} value={stage} onChange={e=>setStage(e.target.value as Stage)}><option value="contact_closure">Before contacts are shared and the file is closed (recommended)</option><option value="office_processing">Before further office processing (blocks approval)</option><option value="document_review">Before office document review (blocks approval)</option></select></label>
 <p>Currently {state.active.mandatoryAdvance?"ON":"OFF"} · {state.active.advanceStage.replace(/_/g," ")}. The switch applies to current office review scheduling; existing quoted amounts and receipts remain unchanged.</p>
 <label>Official reason<textarea required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} style={input}/></label>
 {formMsg&&<p role="status" style={{margin:0,padding:"10px 12px",borderRadius:8,fontWeight:700,background:formMsg.startsWith("✓")?"#ecf8ef":"#fef2f2",color:formMsg.startsWith("✓")?"#166534":"#991b1b"}}>{formMsg}</p>}
 <button disabled={busy} type="submit" style={button}>{busy?"Saving…":"Submit rate proposal"}</button>
 <p style={{margin:0,fontSize:13,color:"#666"}}>This section saves with its own button. The “Save Changes” button at the top of Settings does not change fees.</p></form>
 {state.pending&&<div style={{background:"#fff9e8",padding:12,marginTop:12}}><strong>Pending approval</strong><p>Member {money(state.pending.member)} · Non-member {money(state.pending.nonMember)}{state.pending.freeUntil?` · Free until ${fmt(state.pending.freeUntil)} for ${state.pending.freeScope==="members"?"members only":"everyone"}`:""}</p><p>Advance collection: {state.pending.mandatoryAdvance?"ON":"OFF"} · {state.pending.advanceStage.replace(/_/g," ")}</p><p>{state.pending.reason}</p><p role="status">{state.pending.canApprove?"You are authorized to approve this proposal.":state.pending.approvalBlocker||"Approval requires a different authorized Finance Secretary or Super Admin."}</p>{state.pending.canApprove&&<button type="button" disabled={busy} style={button} onClick={()=>{const pending=state.pending!;let singleOfficerReason:string|undefined;if(pending.requiresSingleOfficerReason){const reason=window.prompt("Official reason for single-officer rate approval (at least 10 characters):");if(!reason||reason.trim().length<10)return;singleOfficerReason=reason.trim();}if(window.confirm("Approve these prospective rates? Existing fees and receipts remain unchanged."))void send({action:"matrimonial_fee_approve",proposalId:pending.id,baseVersion:state.active.version,singleOfficerReason})}}>Approve prospective rates</button>}</div>}
 </>}</>}
 </section>
}
const input={display:"block",width:"100%",boxSizing:"border-box" as const,padding:9,minHeight:44,border:"1px solid #ccd8cf",borderRadius:6,fontSize:16};
const button={background:"#174a35",color:"white",border:0,borderRadius:6,padding:"10px 14px",minHeight:44};
