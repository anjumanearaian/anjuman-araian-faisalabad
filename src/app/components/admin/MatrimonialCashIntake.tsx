import {useState,useEffect} from "react";
import {apiClient} from "../../lib/apiClient";
import {uploadFile} from "../../lib/upload";
type Slip={id:string;transactionReference:string;amount:number;status:string};
export function MatrimonialCashIntake({onSaved,onReview}:{onSaved:()=>void;onReview:()=>void}){
  const [profileId,setId]=useState(()=>new URLSearchParams(window.location.search).get("matrimonialCaseId")||""),[amount,setAmount]=useState(""),[sender,setSender]=useState(""),[remarks,setRemarks]=useState(""),[file,setFile]=useState<File|null>(null),[proof,setProof]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[slip,setSlip]=useState<Slip|null>(null);
  const [page,setPage]=useState(1),[refresh,reload]=useState(0);
  const [queue,setQueue]=useState<{items:{id:string;fee:number;paid:number;active:boolean;pending:boolean;timing:string;status:string}[];more:boolean}|null>(null);
  const [failed,setFailed]=useState(false);
  const [intakeOpen,setIntakeOpen]=useState(()=>Boolean(new URLSearchParams(window.location.search).get("matrimonialCaseId")));
  const [selected,setSelected]=useState<{fee:number;paid:number}|null>(null);
  function choose(x:{id:string;fee:number;paid:number}){if(busy||slip)return;setId(x.id);setSelected({fee:x.fee,paid:x.paid});setAmount("");setSender("");setRemarks("");setFile(null);setProof("");setError("");setIntakeOpen(true);requestAnimationFrame(()=>document.getElementById("matrimonial-intake")?.scrollIntoView({block:"start",behavior:"smooth"}));}
  useEffect(()=>{
    let active=true;setFailed(false);setQueue(null);
    apiClient<NonNullable<typeof queue>>("/finance/matrimonial-balances?page="+page)
      .then(q=>{if(active)setQueue(q)}).catch(()=>{if(active)setFailed(true)});
    return ()=>{active=false};
  },[page,refresh,slip]);
  return <><details open={!profileId||undefined} style={{padding:14,marginBottom:14,border:"1px solid #ddd"}}>
    <summary>Matrimonial balances · واجب الادا فیس</summary>
    <button type="button" style={button} onClick={()=>reload(x=>x+1)}>Refresh balances</button>
    {failed?<p role="alert">Balance check failed. Refresh before collecting.</p>:!queue?<p>Loading…</p>:!queue.items.length?<p>No outstanding balances on this page.</p>:queue.items.map(x=>
      <div key={x.id} style={{padding:12,borderBottom:"1px solid #ddd"}}>
        <b>AAF-MAT-{x.id.replace(/-/g,"").slice(0,8).toUpperCase()}</b> · {x.active?"Active":"Closed / inactive"} · {x.timing==="now"?"Pay now":x.timing==="later"?"Deferred":"Awaiting choice"}
        <p>PKR {x.fee} · Paid {x.paid} · Outstanding {x.fee-x.paid}</p>
        {x.pending||x.status==="submitted"?"Check proof in verification queue before collection":
          <button type="button" disabled={busy||Boolean(slip)} style={button} onClick={()=>choose(x)}>Record actual payment</button>}
      </div>)}
    <div style={{display:"flex",gap:8,alignItems:"center",marginTop:12}}><button type="button" style={button} disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button type="button" style={button} disabled={!queue?.more} onClick={()=>setPage(page+1)}>Next</button></div>
  </details><details id="matrimonial-intake" open={intakeOpen} onToggle={e=>setIntakeOpen(e.currentTarget.open)} style={{scrollMarginTop:16,border:"1px solid #dfcf98",borderRadius:8,padding:14,marginBottom:14}}>
    <summary style={{fontWeight:800,cursor:"pointer",color:"#174a35"}}>Office cash intake / زیر تصدیق کیش سلپ</summary>
    <p>Record only cash actually received with supporting evidence. This generates a pending slip, not an official receipt or cleared payment. An authorized officer must verify it before posting; single-Super-Admin review requires an enabled mode and a separate recorded reason.</p>
    <p lang="ur" dir="rtl">صرف حقیقی وصول شدہ نقد رقم اور متعلقہ ثبوت درج کریں۔ یہ زیر تصدیق سلپ ہے، باقاعدہ رسید نہیں۔ حتمی رسید مجاز مالیاتی افسر کی منظوری کے بعد جاری ہوگی۔</p>
    <form style={{display:"grid",gap:9,maxWidth:650}} onSubmit={async e=>{
      e.preventDefault();if(busy||slip)return;setBusy(true);setError("");
      try{if(!profileId)throw Error("Select the existing case before recording a payment.");if(!Number.isSafeInteger(Number(amount))||Number(amount)<=0)throw Error("Enter actual positive cash received. No payment means no slip.");if(!file&&!proof)throw Error("Upload supporting evidence.");const proofUrl=proof||await uploadFile(file!,"finance-payment-proof");setProof(proofUrl);
        const result=await apiClient<Slip>("/finance/payment-submissions",{method:"POST",body:JSON.stringify({action:"matrimonial_cash_intake",profileId:profileId.trim(),amount:Number(amount),senderName:sender.trim(),proofUrl,remarks:remarks.trim()})});setSlip(result);onSaved();
      }catch(e:any){setError(e?.message||"Cash slip could not be recorded.");}finally{setBusy(false);}
    }}>
      <fieldset disabled={busy||Boolean(slip)} style={{display:"grid",gap:8,border:0,padding:0}}>
      <label>Selected case reference<input readOnly required value={profileId?"AAF-MAT-"+profileId.replace(/-/g,"").slice(0,8).toUpperCase():"Select a case from outstanding balances above"} style={field}/></label>
      {selected&&<p>Selected case: PKR {selected.fee} · Verified receipts {selected.paid} · Outstanding {selected.fee-selected.paid}</p>}
      <label>Actual PKR cash amount<input required type="number" min={1} step={1} value={amount} onChange={e=>setAmount(e.target.value)} style={field}/></label>
      <label>Cash payer<input required maxLength={180} value={sender} onChange={e=>setSender(e.target.value)} style={field}/></label>
      <label>Office cash evidence (image/PDF)<input required={!proof} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{setFile(e.target.files?.[0]||null);setProof("");}} style={field}/></label>
      <label>Official cash intake remarks<textarea required minLength={5} maxLength={500} value={remarks} onChange={e=>setRemarks(e.target.value)} style={field}/></label>
      <label><input type="checkbox" required/> I confirm the recorded amount was actually received and the evidence belongs to this case.</label>
      <button type="submit" style={button}>{busy?"Saving…":"Generate pending cash slip"}</button></fieldset>
      {error&&<p role="alert" style={{color:"#b91c1c"}}>{error}</p>}
      {slip&&<div role="status" style={{background:"#fff9e8",padding:12,overflowWrap:"anywhere"}}><strong>Pending slip / زیر تصدیق</strong><p>{slip.transactionReference}</p><p>PKR {slip.amount.toLocaleString("en-PK")} · {slip.status}</p><p>Not a ledger receipt. Review in the existing Finance Verification Queue.</p><button type="button" style={button} onClick={onReview}>Open payment verification</button> <button type="button" style={button} onClick={()=>{setSlip(null);setId("");setSelected(null);setAmount("");setSender("");setRemarks("");setFile(null);setProof("");}}>New intake</button></div>}
    </form>
  </details></>;
}
const field={display:"block",width:"100%",boxSizing:"border-box" as const,minHeight:44,padding:9,border:"1px solid #cbd5cf",borderRadius:6,fontSize:16};
const button={minHeight:44,padding:10,background:"#174a35",color:"white",border:0,borderRadius:6};
