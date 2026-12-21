import { useState } from "react";
import { apiClient } from "../../lib/apiClient";
type BackupRun={id:number;status:string;conclusion:string|null;createdAt:string;artifactId:number|null};
type BackupState={enabled:boolean;runs:BackupRun[]};
// AEA-BK-02: never infer restore success from a successful archive job.
export function OnlineBackupPanel() {
  const [data,setData]=useState<BackupState|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  async function refresh(){
    setBusy(true);setNotice("");
    try {setData(await apiClient<BackupState>("/online-backup"));}
    catch(e){setNotice(e instanceof Error?e.message:"Backup status unavailable.");}
    finally {setBusy(false);}
  }
  async function requestBackup(){
    if(!window.confirm("Create an encrypted online backup? This does not certify a recovery test."))return;
    setBusy(true);setNotice("");
    try{await apiClient("/online-backup",{method:"POST"});setNotice("Backup requested. Refresh status to check completion; no backup is certified yet.");}
    catch(e){setNotice(e instanceof Error?e.message:"Backup request failed.");}
    finally{setBusy(false);}
  }
  async function download(run:BackupRun){
    setBusy(true);setNotice("");
    try{
      const result=await apiClient<{url:string}>("/online-backup/download",{method:"POST",body:JSON.stringify({runId:run.id,artifactId:run.artifactId})});
      const url=new URL(result.url);
      if(url.protocol!=="https:")throw Error("Download unavailable.");
      const a=document.createElement("a");a.href=url.href;a.rel="noreferrer";a.referrerPolicy="no-referrer";
      document.body.appendChild(a);a.click();a.remove();
      setNotice("Encrypted archive download requested. Check the receipt and independent restore evidence.");
    }catch(e){setNotice(e instanceof Error?e.message:"Download failed.");}
    finally{setBusy(false);}
  }
  const button={minHeight:44,padding:"6px 10px",border:"1px solid #1a4d2e",borderRadius:6,background:"#fff",color:"#1a4d2e",fontWeight:600};
  return <section aria-label="Online backup" style={{display:"grid",gap:8,border:"1px solid #ddd",borderRadius:8,padding:8}}>
    <strong style={{color:"#1a4d2e"}}>Online Backup</strong>
    <button type="button" style={button} disabled={busy} onClick={refresh}>{busy?"Please wait…":"Refresh backup status"}</button>
    {data?.enabled===false&&<small>Online backup is not configured. Keep the existing recovery method until verified activation.</small>}
    {data?.enabled&&<>
      <button type="button" style={button} disabled={busy||data.runs.some(r=>r.status!=="completed")} onClick={requestBackup}>Create encrypted backup</button>
      {data.runs.length===0&&<small>No backup jobs found.</small>}
      {data.runs.map(run=><div key={run.id} style={{borderTop:"1px solid #ddd",paddingTop:8,fontSize:12}}>
        <div>{new Date(run.createdAt).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})}</div>
        <div>{run.conclusion||run.status}</div>
        {run.artifactId&&<button type="button" style={button} disabled={busy} onClick={()=>download(run)}>Download archive &amp; receipt</button>}
      </div>)}
      <small>Archive completion is not independent restore verification.</small>
    </>}
    {notice&&<small role="status">{notice}</small>}
  </section>;
}
