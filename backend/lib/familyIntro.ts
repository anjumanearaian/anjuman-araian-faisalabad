import {createHash} from "node:crypto";
import {isAdultCandidateAge} from "./matrimonialBaselinePolicy";

export type EventRow = {actorId:string,action:string,payload:string,stamp:Date};
export function ready(p:any) {
  return p?.authUserId && p.isActive && p.showOnPortal && p.status==="approved" &&
    p.candidateConsent===true && ["received","verified"].includes(p.paymentStatus) &&
    ["committee_verified","identity_checked"].includes(p.verificationStatus) &&
    isAdultCandidateAge(p.age) &&
    p.privacyData?.privateIntro===true && p.privacyData.contactVisibility==="mutual_interest";
}
export function binding(rows:any[]) {
  return createHash("sha256").update(JSON.stringify(rows.map(p=>[p.id,p.authUserId,p.email,p.updatedAt,p.photoUrl]))).digest("hex");
}
export function summarize(events:EventRow[],me:string,other:string,key:string) {
  const last=(actions:string[],actor?:string)=>events.find(e=>actions.includes(e.action)&&(!actor||actor===e.actorId));
  const permits=(id:string)=> {
    const e=last(["allow","withdraw"],id);
    return e?.action==="allow" && e.payload===key;
  };
  const allowed=permits(me),mutual=allowed&&permits(other);
  const date=last(["propose","confirm","cancel","withdraw"]);
  const scheduled=mutual && date && ["propose","confirm"].includes(date.action);
  const permitsPhoto=(actor:string)=>{
    const lastEvent=last(["photoOn","photoOff","withdraw"],actor);
    return lastEvent?.action==="photoOn"&&lastEvent.payload===key;
  };
  return {allowed,mutual,photoAllowed:permitsPhoto(me),bothPhotos:permitsPhoto(me)&&permitsPhoto(other),note:last(["note"],me)?.payload||"",
    date:scheduled?date.payload:"",confirmed:!!scheduled&&date.action==="confirm",
    canConfirm:!!scheduled&&date.action==="propose"&&date.actorId===other,
    history:events.filter(e=>e.action!=="note"||e.actorId===me).slice(0,40)
      .map(e=>({action:e.action,mine:e.actorId===me,stamp:e.stamp}))};
}
export function validChange(s:ReturnType<typeof summarize>,action:string,value:string,now:number){
  if(action==="photoOff")return s.photoAllowed;
  if(action==="photoOn")return s.mutual&&!s.photoAllowed;
  if(action==="allow")return !s.allowed;
  if(action==="withdraw")return s.allowed;
  if(["close","finish","note"].includes(action))return true;
  if(!s.mutual)return false;
  if(action==="cancel")return !!s.date;
  const t=Date.parse(value+"T00:00:00+05:00");
  if(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(t)||t<=now||
     new Date(t+18000000).toISOString().slice(0,10)!==value)return false;
  if(action==="confirm")return s.canConfirm&&value===s.date;
  return action==="propose"&&!s.date;
}
