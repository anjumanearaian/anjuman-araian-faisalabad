import {useEffect,useState} from "react";
import {apiClient} from "../../lib/apiClient";
import type {MatrimonialProfile} from "../../lib/matrimonialStore";
const panel={background:"#f4f8f4",border:"1px solid #dce6df",padding:16,borderRadius:10,margin:"12px 0"};
const field={width:"100%",maxWidth:480,padding:10,border:"1px solid #b9cabe",borderRadius:6,boxSizing:"border-box" as const,fontSize:14};
const btn={background:"#194b35",color:"white",border:0,padding:"10px 14px",borderRadius:8,fontWeight:700,cursor:"pointer",minHeight:44};
type Evidence={state:string;at?:string;reference?:string;code?:string};
export function LegacyConsentOffice({profile,canManage}:{profile:MatrimonialProfile;canManage:boolean}){
  const [status,setStatus]=useState<Evidence|null>(null),[email,setEmail]=useState(""),[ref,setRef]=useState(""),[checked,setChecked]=useState(false),[code,setCode]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const path="/matrimonial/"+encodeURIComponent(profile.id)+"/legacy-consent";
  useEffect(()=>{let active=true;apiClient<Evidence>(path,{cache:"no-store"}).then(x=>{if(active)setStatus(x)}).catch(()=>{if(active)setError("Consent evidence could not be loaded.")});return()=>{active=false}},[path]);
  async function send(action:"issue"|"revoke"){
    if(!canManage||busy)return;
    const reason=action==="revoke"?window.prompt("Record reason for revoking evidence (min. 5 characters)."):null;
    if(action==="revoke"&&!reason)return;
    setBusy(true);setError("");setCode("");
    try{
      const result=await apiClient<Evidence>(path,{method:"POST",body:JSON.stringify(action==="issue"?{action,email,identityReviewed:checked,evidenceReference:ref,expectedUpdatedAt:profile.updatedAt}:{action,reason})});
      setStatus(result);setCode(result.code||"");setEmail("");setRef("");setChecked(false);
    }catch(err:any){setError(err.message||"Unable to save evidence.");}finally{setBusy(false);}
  }
  return <details style={panel}><summary style={{fontWeight:700,color:"#194b35",cursor:"pointer"}}>Legacy case consent evidence · سابقہ کیس کی رضامندی</summary>
    <p>Evidence only. The original case and finance record remain unchanged. No automatic approval, ownership transfer or matching permission.</p>
    <p role="status">Evidence status: {status?.state.replace(/_/g," ")||"Unavailable"}{status?.reference?" · "+status.reference:""}</p>
    {error&&<p role="alert" style={{color:"#a52222"}}>{error}</p>}
    {canManage&&status&&<div style={{display:"grid",gap:10}}>
      {["awaiting_candidate","acknowledged"].includes(status.state)?<button type="button" style={btn} disabled={busy} onClick={()=>void send("revoke")}>Revoke consent request/evidence</button>:<>
        <label>Adult candidate's verified account email<br/><input style={field} type="email" value={email} onChange={x=>setEmail(x.target.value)}/></label>
        <label>Office identity evidence reference (no CNIC number)<br/><input style={field} value={ref} maxLength={200} onChange={x=>setRef(x.target.value)}/></label>
        <label><input type="checkbox" checked={checked} onChange={x=>setChecked(x.target.checked)}/> I independently checked the adult candidate's identity and verified this account contact.</label>
        <button type="button" style={btn} disabled={busy||!checked||!email||ref.trim().length<5||!["identity_checked","committee_verified"].includes(profile.verificationStatus||"")} onClick={()=>void send("issue")}>Create private consent request</button>
      </>}
      {code&&<div><p>Give this one-time code privately to the verified adult candidate only. It expires after 24 hours or a case revision. Do not publish it.</p><input style={field} readOnly value={code}/></div>}
    </div>}
  </details>;
}
export function LegacyConsentAcknowledgement(){
  const [code,setCode]=useState(""),[adult,setAdult]=useState(false),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function accept(){if(busy||!adult||!consent||!code.trim())return;setBusy(true);setMessage("");
    try{await apiClient("/matrimonial/legacy-consent/acknowledge",{method:"POST",body:JSON.stringify({code:code.trim(),adult,consent})});setMessage("Your acknowledgement was recorded for office review. No private file access or approval was granted.");setCode("");setAdult(false);setConsent(false);}
    catch(e:any){setMessage(e.message||"Request unavailable.");}finally{setBusy(false);}
  }
  return <details style={panel}><summary style={{color:"#194b35",fontWeight:700,cursor:"pointer"}}>Existing office record: private consent acknowledgement</summary><p>Only an adult candidate who has already completed an independent office identity check may acknowledge an existing record. This is optional; it does not create a new profile or release anyone's data.</p><div style={{display:"grid",gap:9}}><label>Private office reference code<br/><input style={field} value={code} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label><label><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/> I am 18 or older and the person whose existing record was reviewed.</label><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I voluntarily confirm the office consent review of my existing record. This does not authorize sharing my personal information.</label><button type="button" style={btn} disabled={busy||!adult||!consent||!code.trim()} onClick={()=>void accept()}>Record acknowledgement</button><p role="status">{message}</p></div></details>;
}
