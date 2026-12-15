import {useState,useEffect} from "react";
import {apiClient} from "../../lib/apiClient";
type Stage="document_review"|"office_processing";
type Rates={version:string;member:number;nonMember:number;mandatoryAdvance:boolean;advanceStage:Stage};
type State={available:boolean;active:Rates;pending:null|{id:string;member:number;nonMember:number;mandatoryAdvance:boolean;advanceStage:Stage;reason:string;baseVersion:string;canApprove?:boolean;approvalBlocker?:string|null;requiresSingleOfficerReason?:boolean};singleSuperAdminMode?:boolean};
const endpoint="/finance/payment-submissions";
export function MatrimonialFeePolicy(){
 const [state,setState]=useState<State|null>(null),[member,setMember]=useState(""),[nonMember,setNonMember]=useState(""),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [mandatory,setMandatory]=useState(false),[stage,setStage]=useState<Stage>("office_processing");
 function accept(s:State){setMandatory(s.active.mandatoryAdvance);setStage(s.active.advanceStage);setState(s);setMember(String(s.active.member));setNonMember(String(s.active.nonMember));setReason("");}
 async function read(){setBusy(true);setError("");try{accept(await apiClient<State>(endpoint+"?view=matrimonial_fee_policy",{cache:"no-store"}));}catch(e:any){setError(e?.message||"Fee policy unavailable.");}finally{setBusy(false);}}
 useEffect(()=>{void read()},[]);
 async function send(payload:Record<string,unknown>){setBusy(true);setError("");try{accept(await apiClient<State>(endpoint,{method:"POST",body:JSON.stringify(payload)}));}catch(e:any){setError(e?.message||"Policy request failed. Reload.");}finally{setBusy(false);}}
 return <section style={{border:"1px solid #d8e5dc",padding:14,borderRadius:9,marginBottom:14}}>
 <h3 style={{color:"#174a35",marginTop:0}}>New case fee schedule / نئی فیس کی منظوری</h3>
 <p>Changes apply to future quotes only, never existing cases or receipts. Initial registration and document submission remain available without a receipt. The advance switch controls specified office review scheduling only, and does not waive official finance, eligibility or consent checks. Case-specific fee revisions and installments are separate. Full fee waivers are not permitted.</p>
 <button type="button" disabled={busy} onClick={()=>void read()} style={button}>{state?"Refresh approved rates":"Load approved rates"}</button>
 {error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
 {state&&<><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(155px,1fr))",gap:10,margin:"12px 0"}}>{[["Current member",state.active.member],["Current non-member",state.active.nonMember]].map(([label,value])=><div key={label} style={{background:"#f3f7f4",padding:12,borderRadius:8}}><small>{label}</small><div style={{fontSize:21,fontWeight:800,color:"#174a35"}}>PKR {Number(value).toLocaleString("en-PK")}</div></div>)}</div>{state.singleSuperAdminMode&&<p>Central Super Admin mode: you may review your own proposal with an explicit recorded reason. Existing quotes and receipts remain unchanged.</p>}
 {!state.available?<p role="alert">Fee policy store unavailable. Baseline rates remain active; configuration is disabled.</p>:<>
 <form onSubmit={e=>{e.preventDefault();void send({action:"matrimonial_fee_propose",member:Number(member),nonMember:Number(nonMember),mandatoryAdvance:mandatory,advanceStage:stage,reason,baseVersion:state.active.version})}} style={{display:"grid",gap:10,maxWidth:600}}>
 <label>Member rate (PKR)<input required type="number" min={1} max={1000000000} step={1} value={member} onChange={e=>setMember(e.target.value)} style={input}/></label>
 <label>Non-member rate (PKR)<input required type="number" min={1} max={1000000000} step={1} value={nonMember} onChange={e=>setNonMember(e.target.value)} style={input}/></label>
 <label><input type="checkbox" checked={mandatory} onChange={e=>setMandatory(e.target.checked)}/> Mandatory advance collection / لازمی پیشگی فیس</label>
 <label>Applicable stage<select style={input} value={stage} onChange={e=>setStage(e.target.value as Stage)}><option value="office_processing">Before further office processing</option><option value="document_review">Before office document review</option></select></label>
 <p>Currently {state.active.mandatoryAdvance?"ON":"OFF"} · {state.active.advanceStage.replace(/_/g," ")}. The switch applies to current office review scheduling; existing quoted amounts and receipts remain unchanged.</p>
 <label>Official reason<textarea required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} style={input}/></label>
 <button disabled={busy} type="submit" style={button}>Submit rate proposal</button></form>
 {state.pending&&<div style={{background:"#fff9e8",padding:12,marginTop:12}}><strong>Pending approval</strong><p>PKR {state.pending.member} / {state.pending.nonMember}</p><p>Advance collection: {state.pending.mandatoryAdvance?"ON":"OFF"} · {state.pending.advanceStage.replace(/_/g," ")}</p><p>{state.pending.reason}</p><p role="status">{state.pending.canApprove?"You are authorized to approve this proposal.":state.pending.approvalBlocker||"Approval requires a different authorized Finance Secretary or Super Admin."}</p>{state.pending.canApprove&&<button type="button" disabled={busy} style={button} onClick={()=>{const pending=state.pending!;let singleOfficerReason:string|undefined;if(pending.requiresSingleOfficerReason){const reason=window.prompt("Official reason for single-officer rate approval (at least 10 characters):");if(!reason||reason.trim().length<10)return;singleOfficerReason=reason.trim();}if(window.confirm("Approve these prospective rates? Existing fees and receipts remain unchanged."))void send({action:"matrimonial_fee_approve",proposalId:pending.id,baseVersion:state.active.version,singleOfficerReason})}}>Approve prospective rates</button>}</div>}
 </>}</>}
 </section>
}
const input={display:"block",width:"100%",boxSizing:"border-box" as const,padding:9,minHeight:44,border:"1px solid #ccd8cf",borderRadius:6,fontSize:16};
const button={background:"#174a35",color:"white",border:0,borderRadius:6,padding:"10px 14px",minHeight:44};
