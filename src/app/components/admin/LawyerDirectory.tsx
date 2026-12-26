import {useState} from "react";
import {apiClient} from "../../lib/apiClient";
type Entry={id:string;version:string;name:string;authority:string;registration:string;phone?:string;city?:string;evidenceRef:string;checkedOn:string;reviewBy:string;status:string;current:boolean};
type Directory={version:string;entries:Entry[]};
const endpoint="/matrimonial/lawyer-directory/reviews";
const button={padding:10,background:"#174a35",color:"white",borderRadius:6,border:0,minHeight:44};
const input={display:"block",width:"100%",boxSizing:"border-box" as const,minHeight:44,border:"1px solid #aab8ae",borderRadius:5,padding:8};
export function LawyerDirectory(){
 const [data,setData]=useState<Directory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[reason,setReason]=useState("");
 async function load(){setBusy(true);setError("");try{setData(await apiClient<Directory>("/matrimonial/case-report?view=lawyer_directory",{cache:"no-store"}))}catch(e:any){setError(e?.message||"Directory unavailable")}finally{setBusy(false)}}
 async function send(payload:Record<string,unknown>){setBusy(true);setError("");try{setData(await apiClient<Directory>(endpoint,{method:"POST",body:JSON.stringify(payload)}));setReason("")}catch(e:any){setError(e?.message||"Directory update failed")}finally{setBusy(false)}}
 return <details style={{border:"1px solid #cbd5cf",padding:14,margin:"12px 0",borderRadius:8}}>
 <summary style={{fontWeight:800}}>Lawyers list for families · وکلا کی فہرست</summary>
 <p>Admin-only. Record evidence of an actual check with the relevant professional authority. A different authorized administrator must review it. Office verification is not automatic external accreditation. No applicant data or documents are transmitted.</p>
 <button type="button" disabled={busy} onClick={()=>void load()} style={button}>Load directory</button>
 {error&&<p role="alert" style={{color:"#9b2c2c"}}>{error}</p>}
 {data&&<><form onSubmit={e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));void send({action:"lawyer_propose",version:data.version,...v,credentialChecked:true})}} style={{display:"grid",gap:8,maxWidth:650,margin:"12px 0"}}>
 {([["name","Professional name"],["authority","Relevant professional authority"],["registration","Registration number"],["evidenceRef","Restricted office evidence reference (not a public link)"]] as const).map(([name,label])=><label key={name}>{label}<input name={name} required maxLength={name==="registration"?80:name==="evidenceRef"?100:150} style={input}/></label>)}
 <label>Phone for families · خاندان اس نمبر پر بات کریں گے<input name="phone" inputMode="tel" maxLength={20} style={input}/></label><label>City · شہر<input name="city" maxLength={80} style={input}/></label>
 <label>Actual credential check date<input type="date" name="checkedOn" required style={input}/></label><label>Next required review date<input type="date" name="reviewBy" required style={input}/></label>
 <label><input type="checkbox" required/> I checked the actual professional record and retained evidence in the restricted office file.</label>
 <button type="submit" disabled={busy} style={button}>Submit for independent office approval</button></form>
 <label>Review / suspension reason<input style={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label>
 <div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left",borderSpacing:8}}><thead><tr><th>Professional</th><th>Authority / registration</th><th>Evidence / dates</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.entries.map(e=><tr key={e.id}><td>{e.name}<br/>{[e.phone,e.city].filter(Boolean).join(" · ")}</td><td>{e.authority} / {e.registration}</td><td>{e.evidenceRef}<br/>{e.checkedOn} / {e.reviewBy}</td><td>{e.status==="verified"?(e.current?"Office verified; review current":"Review overdue"):e.status}</td><td>{e.status==="pending"&&<button type="button" disabled={busy||reason.trim().length<5} onClick={()=>void send({action:"lawyer_approve",entryId:e.id,entryVersion:e.version,version:data.version,reason})}>Approve evidence</button>}{e.status!=="suspended"&&<button type="button" disabled={busy||reason.trim().length<5} onClick={()=>void send({action:"lawyer_suspend",entryId:e.id,entryVersion:e.version,version:data.version,reason})}>Suspend</button>}</td></tr>)}</tbody></table></div>
 {!data.entries.length&&<p>No verified professional records have been entered.</p>}</>}
 </details>
}
