import {useState,useEffect} from "react";
type Props={profileId?:string};
export function OfficePdfExport({profileId}:Props){
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{setFile(null);setUrl("");setMessage("")},[profileId]);
 useEffect(()=>{if(!file)return;const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next)},[file]);
 async function prepare(){
   if(busy||!window.confirm(profileId?"Generate a confidential internal PDF? Use an authorized device only.":"Generate a redacted aggregate report for authorized committee use?"))return;
   setBusy(true);setMessage("");setFile(null);setUrl("");
   try{
     const token=sessionStorage.getItem("araian_admin_token");if(!token)throw Error("Admin session required.");
     const endpoint="/api/__proxy__matrimonial__case-report?"+new URLSearchParams(profileId?{view:"office_pdf",profileId}:{view:"committee_pdf"}).toString();
     const response=await fetch(endpoint,{headers:{Authorization:"Bearer "+token},cache:"no-store",redirect:"error"});
     if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error||"Server PDF unavailable. Check renderer and permissions.");}
     const blob=await response.blob();if(blob.type!=="application/pdf"||blob.size>12*1024*1024)throw Error("Invalid PDF response.");
     setFile(new File([blob],profileId?"office-file.pdf":"committee-report.pdf",{type:"application/pdf"}));
     setMessage("PDF generated. Review before download.");
   }catch(e:any){setMessage(e?.message||"PDF generation failed.");}finally{setBusy(false);}
 }
 async function share(){
   if(!file||profileId)return;
   if(!window.confirm("Share only this redacted committee report with an authorized recipient? External copies cannot be recalled."))return;
   try{
     if(!navigator.canShare?.({files:[file]})){setMessage("File sharing is unavailable on this browser. Download the PDF and attach it manually in your approved committee channel.");return;}
     await navigator.share({files:[file],title:"Committee aggregate report"});setMessage("Share sheet closed. Delivery is not confirmed.");
   }catch(e:any){setMessage(e?.name==="AbortError"?"Sharing cancelled.":"Could not open file sharing. Download instead.")}
 }
 return <section style={{padding:12,border:"1px solid #ccd8cf",borderRadius:8,margin:"10px 0"}} className="print-actions">
 <b>{profileId?"Confidential server-generated Unicode PDF":"Redacted committee PDF / WhatsApp document"}</b>
 <p>{profileId?"Internal office only. No external share button.":"Aggregate counts only. No individual candidate information. Preview, then use the device share sheet or download."}</p>
 <button type="button" disabled={busy} onClick={()=>void prepare()}>{busy?"Generating…":"Generate Unicode PDF"}</button>
 {file&&url&&<div style={{marginTop:10,display:"flex",gap:12,flexWrap:"wrap"}}><a href={url} target="_blank" rel="noopener noreferrer">Preview PDF</a><a href={url} download={file.name}>Download PDF</a>{!profileId&&<button type="button" onClick={()=>void share()}>Share document (select WhatsApp if available)</button>}</div>}
 <p role="status">{message}</p>
 </section>;
}
