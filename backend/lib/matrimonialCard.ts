// AEA-MAT-03 / GOV-03/09. Basic rishta card: the only profile view allowed outside the matching flow.
// Shown publicly ONLY when the adult candidate is approved, verified, consented and has allowed
// WhatsApp/group sharing. Never includes name, phone, address, CNIC, photo or exact family details.
import { adultMatchReviewAllowed } from "./matrimonialConsentGate";
import { scopedVerificationLabel } from "./matrimonialSafeguards";
export const profileCode = (id: string) => `AAF-MAT-${String(id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
const cleanText = (v: unknown) => String(v ?? "").trim();
const jsonValue = (value: any) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
export const PUBLIC_SITE="https://anjumanearaian.org";
export const publicCardUrl=(id:string)=>PUBLIC_SITE+"/rishta/"+profileCode(id);
export const publicShareAllowed=(p:any)=>Boolean(p&&adultMatchReviewAllowed(p)&&jsonValue(p.privacyData).shareGroup===true);
// The website list is wider than a shared link, so it needs the answer to the question that names the website.
export const LISTING_NOTICE_VERSIONS=["2026-12-23-v3","2026-12-23-v2"];
// Weight and the wanted city were first named in version 3 of the question.
const namedInNotice=(privacy:any)=>jsonValue(privacy.sharingAnswer).answer==="yes"&&jsonValue(privacy.sharingAnswer).noticeVersion==="2026-12-23-v3";
export const publicListAllowed=(p:any)=>{const a=jsonValue(jsonValue(p?.privacyData).sharingAnswer);return publicShareAllowed(p)&&a.answer==="yes"&&LISTING_NOTICE_VERSIONS.includes(a.noticeVersion);};
// Public text must never carry contact details: drop any value with a phone number, email or link.
const CONTACT_LIKE=/\d[\d\s().-]{5,}\d|@|https?:|www\.|\.(com|pk|net|org)\b/i;
const safeWord=(v:unknown,max=60)=>{const t=cleanText(v);return t&&t.length<=max&&!CONTACT_LIKE.test(t)&&/^[\p{L}\p{M}\p{N} .,()&/+-]+$/u.test(t)?t:undefined;};
export function basicCard(p:any){
  const privacy=jsonValue(p.privacyData),pref=jsonValue(p.preferenceData),profile=jsonValue(p.profileData);
  const list=(e:any)=>{const v=Array.isArray(e?.primary)?e.primary.join(", "):e?.primary;return safeWord(v,80);};
  const age=pref.age;
  return {
    profileCode:profileCode(p.id),gender:p.gender==="female"?"female":"male",age:/^\d{2,3}$/.test(String(p.age))?String(p.age):undefined,
    city:privacy.broadLocation===false?undefined:safeWord(p.city),country:safeWord(p.country)||"Pakistan",
    education:safeWord(p.education,80),profession:safeWord(p.profession,80),maritalStatus:safeWord(p.maritalStatus||profile.maritalStatus),
    heightCm:privacy.showHeight===false?undefined:(Number.isInteger(p.heightCm)?p.heightCm:undefined),
    weightKg:privacy.showHeight!==false&&namedInNotice(privacy)&&Number.isInteger(profile.weightKg)&&profile.weightKg>=30&&profile.weightKg<=250?profile.weightKg:undefined,
    familySetup:safeWord(profile.familySetup),
    preferredCity:privacy.sharePreferences===true&&namedInNotice(privacy)?list(pref.city):undefined,
    verified:["identity_checked","committee_verified"].includes(p.verificationStatus),
    verification:scopedVerificationLabel(p.verificationStatus),
    preferredAge:privacy.shareAgeRange===true&&Number.isInteger(age?.min)&&Number.isInteger(age?.max)&&age.min>=18&&age.min<=age.max&&age.max<=110?`${age.min}–${age.max}`:undefined,
    preferredEducation:privacy.sharePreferences===true?list(pref.education):undefined,
    preferredProfession:privacy.sharePreferences===true?list(pref.profession):undefined,
    url:publicCardUrl(p.id),
  };
}
