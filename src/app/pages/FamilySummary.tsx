import {useState} from "react";
import {apiClient} from "../lib/apiClient";
export function FamilySummary({id,initialChannel="institution"}:{id:string;initialChannel?:"institution"|"group"}){
  const [text,setText]=useState(""),[msg,setMsg]=useState("");
  const [channel,setChannel]=useState(initialChannel),[lang,setLang]=useState("ur");
  async function run(action:string){
    try{
      const res=await apiClient<{text:string}>("/matrimonial/"+id+"/summary",{method:"POST",body:JSON.stringify({channel,action,lang})});
      if(action==="preview"||res.text!==text){setText(res.text);setMsg("Check the saved details before sharing.");return;}
      if(action==="copy"){await navigator.clipboard.writeText(text);setMsg("Copied. Send only to the approved audience.");return;}
      if(action==="share"){
        if(navigator.share)await navigator.share({title:"Matrimonial Help Desk",text});
        else {await navigator.clipboard.writeText(text);setMsg("Copied. Paste only into the authorized conversation.")}
        return;
      }
      if(action==="image"){
        const canvas=document.createElement("canvas");
        canvas.width=1080;canvas.height=1350;
        const ctx=canvas.getContext("2d");if(!ctx)throw Error();
        ctx.fillStyle="#faf8f0";ctx.fillRect(0,0,1080,1350);
        ctx.fillStyle="#154935";ctx.fillRect(0,0,1080,190);
        ctx.direction=lang==="ur"?"rtl":"ltr";ctx.textAlign="center";
        const rows=text.split("\n");
        rows.forEach((line,i)=>{
          ctx.fillStyle=i<2?"white":"#154935";
          ctx.font=(i<2?"bold 42px":"36px")+" Arial";
          ctx.fillText(line,540,i<2?75+i*70:260+(i-2)*Math.min(78,1000/Math.max(rows.length-3,1)),965);
        });
        const a=document.createElement("a");a.download="family-introduction.png";a.href=canvas.toDataURL();a.click();return;
      }
      const w=window.open("","_blank");
      if(!w)throw Error();
      w.opener=null;
      w.document.title="Anjuman | Matrimonial";
      const page=w.document.createElement("article");
      page.dir=lang==="ur"?"rtl":"ltr";
      page.style.cssText="white-space:pre-wrap;padding:32px;border-top:8px solid #185137;border-bottom:3px solid #bf9849;font:20px/2 Arial;color:#185137";
      page.textContent=text;w.document.body.append(page);w.print();
    }catch{setText("");setMsg("Check saved approval, sharing consent and browser permissions.");}
  }
  return <section style={{padding:16,background:"#f6f9f6",border:"1px solid #dce6df",borderRadius:10,marginBottom:16,fontSize:14,lineHeight:1.6}}><h3 style={{color:"#194b35",marginTop:0}}>External summary · WhatsApp / PDF</h3>
    <p>Save permissions first. Check the preview for identifying details. External copies cannot be recalled.</p>
    <select aria-label="Audience" value={channel} onChange={e=>{const value=e.target.value;if(value==="institution"||value==="group"){setChannel(value);setText("");}}}><option value="institution">Institution</option><option value="group">WhatsApp group</option></select>
    <select aria-label="Language" value={lang} onChange={e=>{setLang(e.target.value);setText("");}}><option value="ur">اردو</option><option value="en">English</option></select>
    <button type="button" style={{minHeight:44,padding:"10px 14px",background:"#194b35",color:"white",border:0,borderRadius:7,fontWeight:700}} onClick={()=>run("preview")}>Check permission & preview</button>
    {!text&&<p>WhatsApp / PDF sharing becomes available after the server confirms the saved approval and permission for the selected audience.</p>}
    <button type="button" disabled={!text} style={{minHeight:44,padding:"10px 14px",background:"#194b35",color:"white",border:0,borderRadius:7,fontWeight:700,opacity:text?1:.5}} onClick={()=>run("share")}>Share / WhatsApp</button>
    {text&&<><p dir={lang==="ur"?"rtl":"ltr"} style={{whiteSpace:"pre-line"}}>{text}</p>
      <button type="button" onClick={()=>run("copy")}>Copy message</button>
      <button type="button" onClick={()=>run("image")}>Download PNG</button> · <button type="button" onClick={()=>run("print")}>Print / Save PDF</button></>}
    <p role="status">{msg}</p></section>;
}
