// AEA-MAT-03 / GOV-03/09. Basic rishta card: the only profile view allowed outside the matching flow.
// Shown publicly ONLY when the adult candidate consented and has allowed
// WhatsApp/group sharing. Never includes name, phone, address, CNIC, photo or exact family details.
import { adultMatchReviewAllowed, openForMatching } from "./matrimonialConsentGate";
import { scopedVerificationLabel } from "./matrimonialSafeguards";
export const profileCode = (id: string) => `AAF-MAT-${String(id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
const cleanText = (v: unknown) => String(v ?? "").trim();
const jsonValue = (value: any) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
export const PUBLIC_SITE="https://anjumanearaian.org";
export const publicCardUrl=(id:string)=>PUBLIC_SITE+"/rishta/"+profileCode(id);
// The website list is wider than a shared link, so it needs the answer to the question that names the website.
export const LISTING_NOTICE_VERSIONS=["2026-12-25-v5","2026-12-24-v4","2026-12-23-v3","2026-12-23-v2"];
// Version 5 is no longer a question: the signed declaration authorises the Anjuman to publish the basic facts (owner decision, 25 Dec 2026).
// Versions 4 and 5 say that the small profile opens at once, before the office check. Older answers wait for approval.
const agreedToOpenAtOnce=(p:any)=>{const a=jsonValue(jsonValue(p?.privacyData).sharingAnswer);return a.answer==="yes"&&LISTING_NOTICE_VERSIONS.slice(0,2).includes(a.noticeVersion);};
export const publicShareAllowed=(p:any)=>Boolean(p&&(adultMatchReviewAllowed(p)||(openForMatching(p)&&agreedToOpenAtOnce(p)))&&jsonValue(p.privacyData).shareGroup===true);
// The wanted city was first named in version 3 of the question.
const namedInNotice=(privacy:any)=>jsonValue(privacy.sharingAnswer).answer==="yes"&&LISTING_NOTICE_VERSIONS.slice(0,3).includes(jsonValue(privacy.sharingAnswer).noticeVersion);
export const publicListAllowed=(p:any)=>{const a=jsonValue(jsonValue(p?.privacyData).sharingAnswer);return publicShareAllowed(p)&&a.answer==="yes"&&LISTING_NOTICE_VERSIONS.includes(a.noticeVersion);};
// Public text must never carry contact details: drop any value with a phone number, email or link.
const CONTACT_LIKE=/\d[\d\s().-]{5,}\d|@|https?:|www\.|\.(com|pk|net|org)\b/i;
const safeWord=(v:unknown,max=60)=>{const t=cleanText(v);return t&&t.length<=max&&!CONTACT_LIKE.test(t)&&/^[\p{L}\p{M}\p{N} .,()&/+-]+$/u.test(t)?t:undefined;};
export function basicCard(p:any){
  const privacy=jsonValue(p.privacyData),pref=jsonValue(p.preferenceData),profile=jsonValue(p.profileData);
  // All choices of the family, in order, as many as fit on one line of the card.
  const list=(e:any)=>{
    const all=[e?.primary,e?.secondary,e?.acceptable].flatMap(v=>Array.isArray(v)?v:v?[v]:[]).map(v=>safeWord(v,80)).filter(Boolean) as string[];
    let line="";
    for(const v of new Set(all)){const next=line?line+", "+v:v;if(next.length>80)break;line=next;}
    return line||undefined;
  };
  const age=pref.age,checked=p.status==="approved"&&["identity_checked","committee_verified"].includes(p.verificationStatus);
  return {
    profileCode:profileCode(p.id),gender:p.gender==="female"?"female":"male",age:/^\d{2,3}$/.test(String(p.age))?String(p.age):undefined,
    city:privacy.broadLocation===false?undefined:safeWord(p.city),country:safeWord(p.country)||"Pakistan",
    education:safeWord(p.education,80),profession:safeWord(p.profession,80),maritalStatus:safeWord(p.maritalStatus||profile.maritalStatus),
    heightCm:privacy.showHeight===false?undefined:(Number.isInteger(p.heightCm)?p.heightCm:undefined),
    // Weight stays in the private file. Families do not want it on a public profile (owner, 25 Dec 2026).
    // Only the family's answer about the photo. The photo itself and its address never leave the private part.
    photo:(!p.photoUrl?"none":["mutual_interest","ask_each"].includes(privacy.photoVisibility)?"after_agreement":"hidden") as "none"|"after_agreement"|"hidden",
    familySetup:safeWord(profile.familySetup),
    // Where the family looks: the cities, else the region or country it chose. An empty box in the form means that it does not matter.
    preferredCity:privacy.sharePreferences===true&&namedInNotice(privacy)?list(pref.city)||(["All Pakistan","All Punjab","Overseas"].includes(profile.region)?profile.region as string:undefined)||list(pref.country)||"Any area":undefined,
    verified:checked,
    // Sent by an Anjuman member. It does not say that the CNIC was checked.
    memberFile:profile.noApproval?.kind==="member",
    verification:checked?scopedVerificationLabel(p.verificationStatus):null,
    preferredAge:privacy.shareAgeRange===true&&Number.isInteger(age?.min)&&Number.isInteger(age?.max)&&age.min>=18&&age.min<=age.max&&age.max<=110?`${age.min}–${age.max}`:undefined,
    preferredEducation:privacy.sharePreferences===true?list(pref.education):undefined,
    preferredProfession:privacy.sharePreferences===true?list(pref.profession):undefined,
    url:publicCardUrl(p.id),
  };
}
