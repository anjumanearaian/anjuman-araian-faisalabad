import {useEffect,useRef,useState} from "react";
import {apiClient} from "../../lib/apiClient";
import type {Member} from "../../lib/memberStore";
const panel={border:"1px solid #dce6df",borderRadius:10,padding:14,margin:"14px 0",background:"#f6f9f6"};
const button={background:"#194b35",color:"white",border:0,borderRadius:7,padding:"10px 12px",minHeight:44,cursor:"pointer",fontWeight:700};
const field={display:"block",padding:10,border:"1px solid #c4d4c9",borderRadius:6,width:"100%",maxWidth:480,boxSizing:"border-box" as const};
type Review={label:string;fee:number|null;currency:string;latest?:{amount:number;category:string;receiptNo?:string;transactionDate:string}|null;matching?:{amount:number;receiptNo?:string}|null;exactFull:boolean;member:{updatedAt:string;membershipType:string}};
export function MemberFeeReview({member,canCorrect,onSaved}:{member:Member;canCorrect:boolean;onSaved:()=>void}){
 const [type,setType]=useState<string>(member.membershipType),[review,setReview]=useState<Review|null>(null),[reason,setReason]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const endpoint="/members/"+encodeURIComponent(member.id);
 useEffect(()=>{let live=true;setReview(null);setError("");apiClient<Review>(endpoint+"/fee-review?type="+encodeURIComponent(type),{cache:"no-store"}).then(x=>{if(live)setReview(x)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[endpoint,type]);
 async function correct(){if(!review||!canCorrect||busy||reason.trim().length<5)return;if(!window.confirm("Change membership category and return this member to pending review? Existing payments and receipt IDs will be preserved."))return;setBusy(true);setError("");try{await apiClient(endpoint+"/membership-category",{method:"PATCH",body:JSON.stringify({type,reason:reason.trim(),expectedUpdatedAt:review.member.updatedAt})});onSaved()}catch(e:any){setError(e.message)}finally{setBusy(false)}}
 return <section style={panel}><h3 style={{color:"#194b35",marginTop:0}}>Fee & category review</h3><label>Review category<select style={field} value={type} onChange={e=>setType(e.target.value)}><option value="ordinary">Annual</option><option value="life">Lifetime</option><option value="patron">Patron</option><option value="overseas">Overseas</option></select></label>
 {review?<><p>Configured category: {review.label} · {review.fee===null?"Separate currency/rate review required":"PKR "+review.fee.toLocaleString("en-PK")}</p><p>Latest linked posted receipt: {review.latest?"PKR "+review.latest.amount.toLocaleString("en-PK")+" · "+review.latest.category+" · "+(review.latest.receiptNo||"No receipt no."):"None found"}</p><p>{review.exactFull?"A matching full-value receipt exists. Review its period and proof.":"Full category fee not established by a matching single receipt."}</p><p style={{fontSize:12}}>This comparison does not allocate installments, prior renewals or historical receipts. No financial record is changed by choosing a category.</p></>:<p>Fee evidence unavailable or loading.</p>}
 <a href={"/admin/finance#finance-ledger"} style={{color:"#194b35"}}>Open Finance Ledger</a>
 {canCorrect&&type!==member.membershipType&&<><label style={{display:"block",marginTop:10}}>Official reason<input style={field} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label><button type="button" disabled={busy||!review||reason.trim().length<5} style={button} onClick={()=>void correct()}>Save category correction for review</button></>}
 {error&&<p role="alert">{error}</p>}</section>
}
export function ProtectedSummaryActions({endpoint,allowShare=true,autoPrepare=false}:{endpoint:string;allowShare?:boolean;autoPrepare?:boolean}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const revision=useRef(0);
 async function prepare(){
   const generation=++revision.current;setBusy(true);setFile(null);setMessage("");
   try{const x=await apiClient<{filename:string;pdfBase64:string}>(endpoint,{cache:"no-store"});
     if(generation!==revision.current)return;
     setFile(new File([Uint8Array.from(atob(x.pdfBase64),c=>c.charCodeAt(0))],x.filename,{type:"application/pdf"}));setMessage("PDF ready. Choose View, Download or Share.");
   }catch(e:any){if(generation===revision.current)setMessage(e.message||"PDF unavailable");}
   finally{if(generation===revision.current)setBusy(false)}
 }
 useEffect(()=>{revision.current++;setFile(null);setMessage("");setBusy(false);if(autoPrepare)void prepare();return()=>{revision.current++}},[endpoint,autoPrepare]);
 function preview(){if(!file)return;const url=URL.createObjectURL(file);window.open(url,"_blank","noopener,noreferrer");setTimeout(()=>URL.revokeObjectURL(url),60000);}
 function download(){if(!file)return;const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function share(){if(!file||!allowShare)return;try{if(!navigator.share||!navigator.canShare?.({files:[file]})){download();setMessage("Attach the downloaded PDF manually in WhatsApp.");return;}await navigator.share({files:[file],title:"Anjuman document summary"});setMessage("Share dialog completed; delivery is not verified.");}catch(e:any){setMessage(e.name==="AbortError"?"Share cancelled.":"Share unavailable. Download and attach manually.")}}
 return <section style={panel}><h3 style={{color:"#194b35",margin:"0 0 8px",fontSize:18}}>PDF & documents · دستاویزات</h3><p style={{fontSize:14,lineHeight:1.6}}>Private identity documents are excluded. {allowShare?"Share only with a trusted recipient.":"Office copy: external sharing requires the separate consent-controlled summary."}</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" style={button} disabled={busy} onClick={()=>void prepare()}>{busy?"Preparing PDF…":file?"Refresh PDF":"Prepare PDF"}</button><button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={preview}>View PDF</button><button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={download}>Download PDF</button>{allowShare&&<button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={()=>void share()}>Share PDF / WhatsApp</button>}</div><p role="status" style={{fontSize:14,lineHeight:1.6}}>{message||(!file&&!busy?"Prepare the PDF first to enable document actions.":"")}</p></section>
}
