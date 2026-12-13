import {useState} from "react";
import {apiClient} from "../lib/apiClient";
export function FamilySummary({id}:{id:string}){
  const [text,setText]=useState(""),[msg,setMsg]=useState("");
  const [channel,setChannel]=useState("institution"),[lang,setLang]=useState("ur");
  async function run(action:string){
    try{
      const res=await apiClient<{text:string}>("/matrimonial/"+id+"/summary",{method:"POST",body:JSON.stringify({channel,action,lang})});
      if(action==="preview"||res.text!==text){setText(res.text);setMsg("Check the saved details before sharing.");return;}
      if(action==="copy"){await navigator.clipboard.writeText(text);setMsg("Copied. Send only to the approved audience.");return;}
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
  return <details style={{padding:16,background:"white",marginBottom:16}}><summary>Saved profile · WhatsApp / institution / PDF</summary>
    <p>Save permissions first. Check the preview for identifying details. External copies cannot be recalled.</p>
    <select aria-label="Audience" value={channel} onChange={e=>{setChannel(e.target.value);setText("");}}><option value="institution">Institution</option><option value="group">WhatsApp group</option></select>
    <select aria-label="Language" value={lang} onChange={e=>{setLang(e.target.value);setText("");}}><option value="ur">اردو</option><option value="en">English</option></select>
    <button type="button" onClick={()=>run("preview")}> · Preview</button>
    {text&&<><p dir={lang==="ur"?"rtl":"ltr"} style={{whiteSpace:"pre-line"}}>{text}</p>
      <button type="button" onClick={()=>run("copy")}>Copy message</button> · <button type="button" onClick={()=>run("print")}>Print / Save PDF</button></>}
    <p role="status">{msg}</p></details>;
}
