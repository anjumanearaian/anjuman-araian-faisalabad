// GOV-03/09: administrative display labels are never permission states.
export const canonicalVerificationStates=["unverified","pending","identity_checked","committee_verified","unable_to_verify","rejected"] as const;
export type VerificationLabel={id:string;canonical:string;en:string;ur:string;order:number;active:boolean};
export const defaultVerificationLabels:VerificationLabel[]=[
 {id:"unverified",canonical:"unverified",en:"Unverified",ur:"غیر تصدیق شدہ",order:10,active:true},
 {id:"pending",canonical:"pending",en:"Under Verification",ur:"زیر تصدیق",order:20,active:true},
 {id:"identity_checked",canonical:"identity_checked",en:"Identity Checked",ur:"شناخت کی جانچ مکمل",order:30,active:true},
 {id:"committee_verified",canonical:"committee_verified",en:"Committee Verified",ur:"کمیٹی سے تصدیق شدہ",order:40,active:true},
 {id:"unable_to_verify",canonical:"unable_to_verify",en:"Unable to Verify",ur:"تصدیق ممکن نہیں",order:50,active:true},
 {id:"rejected",canonical:"rejected",en:"Rejected",ur:"مسترد",order:60,active:true}
];
export function validRegistryLabel(label:VerificationLabel,previous?:VerificationLabel):boolean{
 return canonicalVerificationStates.some(s=>s===label.canonical)&&Boolean(label.id)&&label.en.trim().length>=2&&label.en.length<=80&&label.ur.trim().length>=2&&label.ur.length<=80&&Number.isInteger(label.order)&&label.order>=0&&label.order<=9999&&typeof label.active==="boolean"&&(!previous||previous.id===label.id&&previous.canonical===label.canonical);
}
export function labelMayDescribe(label:VerificationLabel,current:string):boolean{
 return label.active===true&&label.canonical===current&&canonicalVerificationStates.some(s=>s===current);
}
