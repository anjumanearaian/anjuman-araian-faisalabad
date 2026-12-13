import {useState} from "react";
import {apiClient} from "../lib/apiClient";

type View = {photoAllowed:boolean;canOffer:boolean;peerPhoto:boolean;photo?:string;allowed:boolean; mutual:boolean; email?:string; note:string; date:string; confirmed:boolean;
  canConfirm:boolean; closed?:boolean; mailFailed:boolean; history:{action:string;mine:boolean;stamp:string}[]};

export function FamilyContact({id}:{id:string}) {
  const [reason,setReason]=useState("undisclosed");
  const [data,setData]=useState<View>(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [note,setNote]=useState(""),[date,setDate]=useState("");
  async function send(action:string,value=""){
    if(busy)return;
    if(action==="photoOn"&&!confirm("Allow this family to view your candidate photo only after both agree? They may retain a copy."))return;
    if(action==="allow"&&!confirm("Share your account email with this family once both agree? Withdrawal cannot recall an address already seen."))return;
    if(action==="close"&&!confirm("End only this introduction for both families?"))return;
    if(action==="finish"&&!confirm("Stop matching your profile and close ALL its active introductions? The other family’s profile stays available."))return;
    setBusy(true);setMessage("");
    try{
      const v=await apiClient<View>("/matrimonial/match-requests/"+id+"/family",{method:"POST",body:JSON.stringify({action,value})});
      if(v.closed){if(v.mailFailed)alert("Closed. Some email alerts failed.");window.location.reload();return;}
      setData(v);if(action==="read"||action==="note")setNote(v.note);
      setMessage(v.mailFailed?"Saved. Some email alerts failed.":action==="read"?"":"Saved");
    }catch{setData(undefined);setMessage("Refresh to check access and current permissions. Contact the desk if needed.");}
    finally{setBusy(false);}
  }
  const btn=(label:string,action:string,value="")=><button type="button" style={{padding:"8px 10px",background:["finish","close","withdraw"].includes(action)?"#833928":"#185137",color:"white",borderRadius:6,margin:"4px 5px 4px 0"}} onClick={()=>void send(action,value)}>{label}</button>;
  return <fieldset disabled={busy} style={{minWidth:0,fontSize:14,lineHeight:1.6,padding:12,background:"#f6faf7",overflowWrap:"anywhere"}}>
    <legend>Private family contact</legend>
    <p dir="rtl" lang="ur">دونوں کی اجازت سے اکاؤنٹ کی ای میل ظاہر ہوگی۔ پہلے سے دیکھا گیا پتہ واپس نہیں لیا جا سکتا۔ تاریخ طے کرنا شادی کی منظوری نہیں ہے۔</p>
    {btn(data?"Refresh permissions":"Review permissions","read")}
    <div role="status">{busy?"Saving…":message}</div>
    {data&&<>
      {data.allowed?btn("Withdraw email permission","withdraw"):btn("Allow my email for this match","allow")}
      {data.email?<div><a style={{textDecoration:"underline"}} href={"mailto:"+encodeURIComponent(data.email).replace("%40","@")}>{data.email}</a> · Email this family directly</div>:<p>Email hidden until both agree.</p>}
      <div>{data.photoAllowed?btn("Withdraw photo permission","photoOff"):data.canOffer&&data.mutual?btn("Allow photo for this family","photoOn"):"Photo locked · تصویر محفوظ ہے"}
        {data.peerPhoto&&btn("View permitted photo","showPhoto")}
        {data.photo&&<div><strong>Private · Do not forward</strong><img src={data.photo} alt="Consented introduction" style={{display:"block",maxWidth:"100%",maxHeight:280}}/><button type="button" onClick={()=>setData({...data,photo:undefined})}>Hide photo</button></div>}
      </div>
      <label>My private requirements (only this account in the portal)
        <textarea maxLength={600} style={{display:"block",width:"100%",border:"1px solid #acc4ba"}} dir="auto" value={note} onChange={e=>setNote(e.target.value)}/>
      </label>{btn("Save private note","note",note)}
      {data.mutual&&<div><strong>Family meeting date · Pakistan</strong><br/>
        {data.date?<>{data.confirmed?"Agreed":"Proposed"} · {data.date}<br/>{data.canConfirm&&btn("Confirm date","confirm",data.date)}{btn("Cancel date","cancel")}</>:<>
        <input aria-label="Future meeting date" type="date" value={date} onChange={e=>setDate(e.target.value)}/>{date&&btn("Propose date","propose",date)}</>}
      </div>}
      <details><summary>Recent permission and meeting history</summary>{data.history.map((h,i)=><div key={i}>{h.mine?"You":"Other family"} · {h.action} · {new Date(h.stamp).toLocaleString("en-PK",{timeZone:"Asia/Karachi"})} PKT</div>)}</details>
    </>}
    <hr/><label>Reason for closing · اختیاری <select value={reason} onChange={e=>setReason(e.target.value)}>{["undisclosed","withdrawn","no_fit","married_reported","privacy","other"].map(v=><option key={v} value={v}>{v.replace(/_/g," ")}</option>)}</select></label>
    {btn("End this introduction","close",reason)}{btn("Stop all matching for my profile","finish",reason)}
  </fieldset>;
}
