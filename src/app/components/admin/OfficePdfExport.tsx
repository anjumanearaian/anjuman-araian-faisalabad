import {serverSheetPdf,type ServerSheet} from "../../lib/sheetPdf";
import {useState,useEffect,useRef} from "react";
import {useAdmin} from "../../context/AdminContext";
type Props={profileId?:string};
type Kind="office_pdf"|"office_docx"|"closure_pdf"|"closure_docx"|"committee_pdf";
const wordMime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export function OfficePdfExport({profileId}:Props){
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const generation=useRef(0),pending=useRef<AbortController|null>(null);
 const {isAdmin,role}=useAdmin();
 useEffect(()=>{
   const clear=()=>{generation.current++;pending.current?.abort();pending.current=null;setFile(null);setUrl("");setMessage("");setBusy(false);};
   clear();window.addEventListener("araian-admin-session-expired",clear);
   return()=>{generation.current++;pending.current?.abort();pending.current=null;window.removeEventListener("araian-admin-session-expired",clear)};
 },[profileId,isAdmin,role]);
 useEffect(()=>{if(!file)return;const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next)},[file]);
 async function prepare(kind:Kind){
   if(!isAdmin||busy||!window.confirm(profileId?"Generate a confidential internal document? Use an authorized device only.":"Generate a redacted aggregate report for authorized committee use?"))return;
   const seq=++generation.current;
   pending.current?.abort();const controller=new AbortController();pending.current=controller;
   setBusy(true);setMessage("");setFile(null);setUrl("");
   try{
     const token=sessionStorage.getItem("araian_admin_token");if(!token)throw Error("Admin session required.");
     const endpoint="/api/__proxy__matrimonial__case-report?"+new URLSearchParams(profileId?{view:kind,profileId}:{view:"committee_pdf"}).toString();
     const response=await fetch(endpoint,{headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:controller.signal});
     if(response.status===401){window.dispatchEvent(new Event("araian-admin-session-expired"));throw Error("Session expired. Sign in again.");}
     if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error||"Server document unavailable. Check renderer and permissions.");}
     const local=response.headers.get("content-type")?.includes("json")?await response.json().then((x:{filename:string;sheet:ServerSheet})=>serverSheetPdf(x.filename,x.sheet)):null;
     const blob:Blob=local||await response.blob(),word=kind.endsWith("_docx"),mime=word?wordMime:"application/pdf";
     if(blob.type!==mime||blob.size<100||blob.size>12*1024*1024)throw Error("Invalid document response.");
     if(seq!==generation.current||controller.signal.aborted||sessionStorage.getItem("araian_admin_token")!==token)return;
     const base=kind.startsWith("closure")?"case-closure":profileId?"office-file":"committee-report";
     setFile(new File([blob],base+(word?".docx":".pdf"),{type:mime}));
     setMessage("Document generated. Review on an authorized device.");
   }catch(e:any){if(seq===generation.current)setMessage(e?.message||"Document generation failed.");}finally{if(seq===generation.current){pending.current=null;setBusy(false);}}
 }
 async function share(){
   if(!isAdmin||!sessionStorage.getItem("araian_admin_token")||!file||profileId||file.name!=="committee-report.pdf")return;
   if(!window.confirm("Share only this redacted committee report with an authorized recipient? External copies cannot be recalled."))return;
   try{
     if(!navigator.canShare?.({files:[file]})){setMessage("File sharing is unavailable on this browser. Download the PDF and attach it manually in your approved committee channel.");return;}
     await navigator.share({files:[file],title:"Committee aggregate report"});setMessage("Share sheet closed. Delivery is not confirmed.");
   }catch(e:any){setMessage(e?.name==="AbortError"?"Sharing cancelled.":"Could not open file sharing. Download instead.")}
 }
 if(!isAdmin)return null;
 return <section style={{padding:12,border:"1px solid #ccd8cf",borderRadius:8,margin:"10px 0"}} className="print-actions">
 <b>{profileId?"Confidential case documents / خفیہ دفتری دستاویزات":"Redacted committee PDF / WhatsApp document"}</b>
 <p>{profileId?"Choose a concise case review or the detailed office packet. PDF is for review/printing; Word is editable and is not a certified original. Internal use only.":"Aggregate counts only. No individual candidate information. Preview, then use the device share sheet or download."}</p>
 <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
 {profileId?<><button type="button" disabled={busy} onClick={()=>void prepare("closure_pdf")}>Case review PDF</button><button type="button" disabled={busy} onClick={()=>void prepare("closure_docx")}>Case review Word</button><button type="button" disabled={busy} onClick={()=>void prepare("office_pdf")}>Detailed office PDF</button><button type="button" disabled={busy} onClick={()=>void prepare("office_docx")}>Detailed office Word</button></>:<button type="button" disabled={busy} onClick={()=>void prepare("committee_pdf")}>Generate Unicode PDF</button>}
 </div>
 {busy&&<p>Generating…</p>}
 {file&&url&&<div style={{marginTop:10,display:"flex",gap:12,flexWrap:"wrap"}}>{file.type==="application/pdf"&&<a href={url} target="_blank" rel="noopener noreferrer">Preview PDF</a>}<a href={url} download={file.name}>Download {file.type==="application/pdf"?"PDF":"Word"}</a>{!profileId&&<button type="button" onClick={()=>void share()}>Share document (select WhatsApp if available)</button>}</div>}
 <p role="status">{message}</p>
 </section>;
}
