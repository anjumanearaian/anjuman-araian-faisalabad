import {serverSheetPdf,type ServerSheet} from "../../lib/sheetPdf";
import { AddedCategoryOptions } from "../AddedCategoryOptions";
import {useEffect,useRef,useState} from "react";
import {apiClient} from "../../lib/apiClient";
import type {Member} from "../../lib/memberStore";
const panel={border:"1px solid #dce6df",borderRadius:10,padding:14,margin:"14px 0",background:"#f6f9f6"};
const button={background:"#194b35",color:"white",border:0,borderRadius:7,padding:"10px 12px",minHeight:44,cursor:"pointer",fontWeight:700};
const field={display:"block",padding:10,border:"1px solid #c4d4c9",borderRadius:6,width:"100%",maxWidth:480,boxSizing:"border-box" as const};
type Review={label:string;fee:number|null;currency:string;latest?:{amount:number;category:string;receiptNo?:string;transactionDate:string}|null;matching?:{amount:number;receiptNo?:string}|null;exactFull:boolean;postedCorrection?:{receiptId:string;receiptNo:string;updatedAt:string};postedCorrectionError?:string;member:{updatedAt:string;membershipType:string;status:string;paymentStatus:string;membershipBasis?:string}};
type CategoryMode=""|"historical_correction"|"new_review";
export function MemberFeeReview({member,canCorrect,onSaved}:{member:Member;canCorrect:boolean;onSaved:()=>void}){
 const [type,setType]=useState<string>(member.membershipType),[review,setReview]=useState<Review|null>(null),[reason,setReason]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [mode,setMode]=useState<CategoryMode>(""),[reference,setReference]=useState(""),[confirmed,setConfirmed]=useState(false),[reviewType,setReviewType]=useState("");
 const endpoint="/members/"+encodeURIComponent(member.id);
 useEffect(()=>{setType(member.membershipType);setMode("");setReference("");setConfirmed(false);setReason("")},[member.id,member.membershipType]);
 useEffect(()=>{let live=true;setReview(null);setReviewType("");setError("");apiClient<Review>(endpoint+"/fee-review?type="+encodeURIComponent(type),{cache:"no-store"}).then(x=>{if(live){setReview(x);setReviewType(type)}}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[endpoint,type]);
 // AEA-068: historical-basis members are corrected without returning them to Pending.
 const recorded=review?.member.paymentStatus==="recorded"||review?.member.membershipBasis==="historical";
 const historical=recorded&&mode==="historical_correction";
 const posted=Boolean(!recorded&&review?.postedCorrection&&reviewType===type);
 const sameTypeRecovery=posted&&["pending","submitted"].includes(review?.member.paymentStatus||"");
 const ready=Boolean(review&&reviewType===type&&canCorrect&&(type!==review.member.membershipType||sameTypeRecovery)&&reason.trim().length>=5&&(!recorded||mode)&&( !historical||(confirmed&&reference.trim().length>=5&&review?.member.status==="approved")));
 async function correct(){
   if(!review||!ready||busy)return;
   const message=posted?"Apply the confirmed posted receipt "+review.postedCorrection!.receiptNo+" to this membership? Check the proof and fee period. Existing receipts, member approval and publication settings will be preserved. This does not approve a pending member.":historical?"Correct the original historical category? Confirm the original register proves this exact category was already paid. Recorded status, approval and visibility will remain unchanged; no new payment or receipt will be issued.":"Apply for a new category review? The member will return to Pending, web/portal visibility will be paused, and any fee due requires Finance review. Existing receipts will be preserved.";
   if(!window.confirm(message))return;
   setBusy(true);setError("");
   try{await apiClient(endpoint+"/membership-category",{method:"PATCH",body:JSON.stringify({type,reason:reason.trim(),expectedUpdatedAt:review.member.updatedAt,mode:posted?"posted_receipt_correction":historical?"historical_correction":"new_review",...(posted?{receiptId:review.postedCorrection!.receiptId,expectedReceiptUpdatedAt:review.postedCorrection!.updatedAt,confirmedPostedReceipt:true}:{}),...(historical?{confirmedHistoricalCategory:true,historicalReference:reference.trim()}:{})})});onSaved()}catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 return <section style={panel}><h3 style={{color:"#194b35",marginTop:0}}>Fee & category review</h3><label>Review category<select style={field} value={type} disabled={busy} onChange={e=>{setType(e.target.value);setMode("");setConfirmed(false);setReference("")}}><option value="ordinary">Annual</option><option value="life">Lifetime</option><option value="overseas_life">Overseas Lifetime</option><option value="overseas">Overseas Annual</option><AddedCategoryOptions /></select></label>
 {review&&reviewType===type?<><p>Configured category: {review.label} · {review.fee===null?"Separate currency/rate review required":"PKR "+review.fee.toLocaleString("en-PK")}</p><p>Latest linked posted receipt: {review.latest?"PKR "+review.latest.amount.toLocaleString("en-PK")+" · "+review.latest.category+" · "+(review.latest.receiptNo||"No receipt no."):"None found"}</p><p>{review.exactFull?"A matching full-value receipt exists. Review its period and proof.":"Full category fee not established by a matching single receipt."}</p><p style={{fontSize:12}}>This comparison does not allocate installments, prior renewals or historical receipts. No financial record is changed by choosing a category.</p></>:<p>Fee evidence unavailable or loading.</p>}
 <a href={"/admin/finance#finance-ledger"} style={{color:"#194b35"}}>Open Finance Ledger</a>
 {canCorrect&&(type!==member.membershipType||sameTypeRecovery)&&<><label style={{display:"block",marginTop:10}}>Official reason<input style={field} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} disabled={busy}/></label>
 {recorded&&<><label style={{display:"block",marginTop:10}}>Correction type<select style={field} value={mode} onChange={e=>{setMode(e.target.value as CategoryMode);setConfirmed(false);setReference("")}} disabled={busy}><option value="">Select operation</option><option value="historical_correction" disabled={review?.member.status!=="approved"}>Correct previously paid historical category (keeps approval)</option><option value="new_review">New category / fee review (returns to Pending)</option></select></label>
 {historical&&<><label style={{display:"block",marginTop:10}}>Original register / receipt reference<input style={field} value={reference} onChange={e=>setReference(e.target.value)} maxLength={250} disabled={busy}/></label><label style={{display:"flex",alignItems:"center",gap:8,margin:"10px 0"}}><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> I verified the original register confirms this exact category was paid. No new fee is being waived.</label></>}</>}
 {posted?<p>Confirmed receipt correction is available. The existing financial entry and membership approval status will be preserved.</p>:review?.postedCorrectionError&&!recorded?<p>{review.postedCorrectionError}</p>:null}
 <button type="button" disabled={busy||!ready} style={button} onClick={()=>void correct()}>{posted?"Apply verified receipt & correct category":historical?"Save historical correction":"Save category for review"}</button></>}
 {error&&<p role="alert">{error}</p>}</section>
}
export function ProtectedSummaryActions({endpoint,allowShare=true,autoPrepare=false}:{endpoint:string;allowShare?:boolean;autoPrepare?:boolean}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const revision=useRef(0);
 async function prepare(){
   const generation=++revision.current;setBusy(true);setFile(null);setMessage("");
   try{const x=await apiClient<{filename:string;pdfBase64?:string;sheet?:ServerSheet}>(endpoint,{cache:"no-store"});
     if(generation!==revision.current)return;
     const local=x.sheet?await serverSheetPdf(x.filename,x.sheet):null;if(generation!==revision.current)return;
     setFile(local||new File([Uint8Array.from(atob(x.pdfBase64||""),c=>c.charCodeAt(0))],x.filename,{type:"application/pdf"}));setMessage("PDF ready. Choose View, Download or Share.");
   }catch(e:any){if(generation===revision.current)setMessage(e.message||"PDF unavailable");}
   finally{if(generation===revision.current)setBusy(false)}
 }
 useEffect(()=>{revision.current++;setFile(null);setMessage("");setBusy(false);if(autoPrepare)void prepare();return()=>{revision.current++}},[endpoint,autoPrepare]);
 function preview(){if(!file)return;const url=URL.createObjectURL(file);window.open(url,"_blank","noopener,noreferrer");setTimeout(()=>URL.revokeObjectURL(url),60000);}
 function download(){if(!file)return;const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function share(){if(!file||!allowShare)return;try{if(!navigator.share||!navigator.canShare?.({files:[file]})){download();setMessage("Attach the downloaded PDF manually in WhatsApp.");return;}await navigator.share({files:[file],title:"Anjuman document summary"});setMessage("Share dialog completed; delivery is not verified.");}catch(e:any){setMessage(e.name==="AbortError"?"Share cancelled.":"Share unavailable. Download and attach manually.")}}
 return <section style={panel}><h3 style={{color:"#194b35",margin:"0 0 8px",fontSize:18}}>PDF & documents · دستاویزات</h3><p style={{fontSize:14,lineHeight:1.6}}>Private identity documents are excluded. {allowShare?"Share only with a trusted recipient.":"Office copy: external sharing requires the separate consent-controlled summary."}</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" style={button} disabled={busy} onClick={()=>void prepare()}>{busy?"Preparing PDF…":file?"Refresh PDF":"Prepare PDF"}</button><button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={preview}>View PDF</button><button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={download}>Download PDF</button>{allowShare&&<button type="button" style={{...button,opacity:file?1:.5}} disabled={!file||busy} onClick={()=>void share()}>Share PDF / WhatsApp</button>}</div><p role="status" style={{fontSize:14,lineHeight:1.6}}>{message||(!file&&!busy?"Prepare the PDF first to enable document actions.":"")}</p></section>
}
