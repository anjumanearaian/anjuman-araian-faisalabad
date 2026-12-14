import {isAdultCandidateAge} from "./matrimonialBaselinePolicy";
import {recordedAdultSelfConsent} from "./matrimonialConsentGate";
export const outcomes=["follow_up","withdrawn","no_suitable_match","married_reported","married_confirmed","privacy_request","other","undisclosed"] as const;
export const steps=["check_documents","verify_payment","obtain_consent","review_preferences","contact_candidate","review_introduction","confirm_outcome","closed"] as const;
export function requirements(p:any){
  const missing:string[]=[];
  if(!isAdultCandidateAge(p.age))missing.push("Adult age check");
  if(![p.name,p.gender,p.education,p.profession,p.contact,p.maritalStatus,p.city].every(v=>String(v||"").trim()))missing.push("Core details");
  if(!recordedAdultSelfConsent(p))missing.push("Adult self-consent record / delegation review");
  if(!p.email?.trim()||!p.authUserId)missing.push("Email / account link");
  if(!["identity_checked","committee_verified"].includes(p.verificationStatus))missing.push("Identity review");
  const refs=p.profileData?.references;
  if(!Array.isArray(refs)||refs.filter(r=>r&&[r.name,r.profession,r.phone,r.city,r.address].every(v=>String(v||"").trim())).length<2)missing.push("Two references");
  if(!["verified","received"].includes(p.paymentStatus))missing.push("Finance clearance");
  if(p.status!=="approved")missing.push("Approval");
  return missing;
}
export function validReview(input:{nextStep:string;nextDate:string;outcome:string;evidence:string},today:string){
  const {nextStep,nextDate,outcome,evidence}=input;
  if(outcome==="follow_up"){
    const stamp=Date.parse(nextDate+"T00:00:00Z");
    return nextStep!=="closed"&&/^\d{4}-\d{2}-\d{2}$/.test(nextDate)&&nextDate>=today&&Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===nextDate;
  }
  return nextStep==="closed"&&!nextDate&&evidence.trim().length>=3;
}
