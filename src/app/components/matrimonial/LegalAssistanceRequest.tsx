// GOV-03/09: requesting an office referral is not consent to disclose documents.
export function LegalAssistanceRequest({checked,onChange}:{checked:boolean;onChange:(value:boolean)=>void}) {
  return <fieldset style={{border:"1px solid #d8e5dc",borderRadius:9,padding:14,margin:"16px 0",color:"#35493c",fontSize:14,lineHeight:1.65}}>
    <legend style={{fontWeight:800,color:"#174a35"}}>Optional Legal Assistance / اختیاری قانونی معاونت</legend>
    <p>Anjuman may arrange contact with an approved independent lawyer for legal advice or document review. The lawyer's professional fees and any applicable engagement or Vakalatnama are separate from the Matrimonial Help Desk's administrative charges. Declining this option does not affect ordinary registration. No information will be shared with a lawyer without separate permission.</p>
    <p lang="ur" dir="rtl">انجمن درخواست پر منظور شدہ وکیل سے قانونی مشاورت یا دستاویزات کے جائزے کے لیے رابطے کی سہولت فراہم کر سکتی ہے۔ وکیل کی فیس اور قابل اطلاق وکالت نامے کی شرائط انتظامی فیس سے الگ ہوں گی۔ اس سہولت سے انکار عام رجسٹریشن پر اثر انداز نہیں ہوگا۔ الگ اجازت کے بغیر کوئی معلومات وکیل سے شیئر نہیں کی جائیں گی۔</p>
    <label style={{display:"flex",gap:10,alignItems:"center",minHeight:44,cursor:"pointer",fontWeight:600}}><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/><span>I request the office to contact me about this optional service. / میں اس اختیاری سہولت کے بارے میں دفتر سے رابطے کی درخواست کرتا/کرتی ہوں۔</span></label>
  </fieldset>;
}
