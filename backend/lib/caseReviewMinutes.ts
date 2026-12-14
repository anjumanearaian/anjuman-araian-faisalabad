import type {PdfRow} from "./officePdfHtml";
export const minuteChannels=["office","telephone","portal","other"] as const;
export function cleanMinuteText(value:unknown):boolean{
  return typeof value==="string" && value.length<=600 &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value) &&
    !/\S+@\S+|(?:\d[\s-]*){9,}/u.test(value);
}
export function buildCaseMinutesRows(p:Record<string,any>,reviews:Record<string,any>[],detailed=false):PdfRow[]{
  const rows:PdfRow[]=[];
  const add=(label:string,value:unknown)=>rows.push({kind:"row",label,value:String(value??"").trim()||"Not recorded / درج نہیں"});
  const section=(value:string)=>rows.push({kind:"section",value});
  section("Case status / کیس کی حیثیت");
  add("Office reference / دفتری نمبر",p.profileCode);
  add("Case state / موجودہ حالت",p.isActive===true?"Active / فعال":"Inactive / غیر فعال");
  add("Approval / منظوری",p.status);
  add("Payment status / ادائیگی کی حیثیت",p.paymentStatus);
  add("Verification / تصدیق",p.verificationStatus);
  add("Matching visibility / میچنگ",p.showOnPortal===true?"Enabled":"Disabled");
  add("Latest recorded outcome / آخری نتیجہ",reviews[0]?.outcome);
  add("Next action / اگلا مرحلہ",reviews[0]?.nextStep);
  const picked=detailed?reviews.slice(0,40):reviews.slice(0,1);
  section("Recorded minutes / کارروائی کی روداد");
  if(!picked.length)add("Review / جائزہ","No review recorded / کوئی جائزہ درج نہیں");
  for(const row of picked){
    add("Review reference / حوالہ",row.version);
    add("Recorded time / وقت",row.createdAt?new Date(row.createdAt).toISOString():"");
    add("Outcome / نتیجہ",row.outcome);
    add("Next action / اگلا مرحلہ",row.nextStep);
    add("Due date / مقررہ تاریخ",row.nextDate?new Date(row.nextDate).toISOString().slice(0,10):"");
    add("Evidence reference / ثبوت کا حوالہ",row.evidence);
    add("Officer role / افسر کا کردار",row.minutes?.officerRole);
    add("Channel / ذریعہ",row.minutes?.channel);
    add("Summary / خلاصہ",row.minutes?.summary);
    add("Decision / فیصلہ",row.minutes?.decision);
    add("Follow-up / آئندہ کارروائی",row.minutes?.followUp);
    if(detailed)add("Recorded officer ID / افسر کا نمبر",row.actorId);
  }
  if(detailed&&reviews.length>40)add("History / سابقہ ریکارڈ","Latest 40 reviews shown; use authorized case register for the remaining history.");
  rows.push({kind:"note",label:"Document status / دستاویز کی حیثیت",value:"Administrative record only. No independent identity, consent, payment reconciliation or legal certification is implied. This is not a receipt or proof of marriage."});
  return rows;
}
