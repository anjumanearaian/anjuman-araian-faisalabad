import { openedWithoutApproval } from "./matrimonialApproval";
import { isAdultCandidateAge } from "./matrimonialBaselinePolicy";
import { isGuardianRelation } from "./matrimonialGuardian";

// GOV-03/09; interim restriction, NOT independent identity/consent evidence.
// Legacy representative and office-origin records remain stored but cannot be
// activated by a relative's checkbox. A reviewed delegation registry is required.
// A file sent by a relative counts when the relative's named declaration is on record, or the office asked the
// candidate. A recorded refusal always blocks. Both facts are written by the server alone (matrimonialGuardian.ts).
export function familyFileConsent(p: any): boolean {
  const d = p?.profileData && typeof p.profileData === "object" ? p.profileData : {}, family = d.familyConsent, office = d.officeConsent;
  const recorded = (c: any) => c?.agreed === true && Boolean(c.by) && Number.isFinite(Date.parse(c.at));
  return Boolean(p && typeof p.authUserId === "string" && p.authUserId.trim() &&
    p.applicationSource === "guardian_service" && isGuardianRelation(p.relationToCandidate) &&
    office?.agreed !== false && (recorded(family) || recorded(office)) &&
    p.candidateConsent === true && p.candidateConsentAt && isAdultCandidateAge(p.age));
}
// A file typed by the office: an officer recorded who told the office that the adult candidate agrees. The record is
// written by the server with the officer's name (profileData.officeConsent); the tick on the form alone is not enough.
export function officeFileConsent(p: any): boolean {
  const c = p?.profileData && typeof p.profileData === "object" ? p.profileData.officeConsent : null;
  return Boolean(p && p.applicationSource === "admin_manual" && c?.agreed === true && c.by && Number.isFinite(Date.parse(c.at)) &&
    p.candidateConsent === true && p.candidateConsentAt && isAdultCandidateAge(p.age));
}
export function recordedAdultSelfConsent(p: any): boolean {
  return familyFileConsent(p) || officeFileConsent(p) || Boolean(p && typeof p.authUserId === "string" && p.authUserId.trim() &&
    p.relationToCandidate === "Self" && p.applicationSource === "self_service" &&
    p.candidateConsent === true && p.candidateConsentAt &&
    Number.isFinite(new Date(p.candidateConsentAt).getTime()) &&
    isAdultCandidateAge(p.age));
}
// An open file is a small profile without name, photo or number. Files of members open at once; others open when the office
// approves them (owner decision 25 Dec 2026, matrimonialApproval.ts). Everything private still needs adultMatchReviewAllowed on both sides.
export function openForMatching(p: any): boolean {
  return recordedAdultSelfConsent(p) && p.isActive === true && p.showOnPortal === true && ["approved", "pending"].includes(p.status) &&
    !["rejected", "unable_to_verify"].includes(p.verificationStatus);
}
const differentPeople = (a: any, b: any) => a.id !== b.id && !(a.authUserId && a.authUserId === b.authUserId);
export function openPair(a: any, b: any): boolean { return openForMatching(a) && openForMatching(b) && differentPeople(a, b); }
/** Approved by the office after the CNIC check, or a file that needs no approval (a member's own file, see matrimonialApproval.ts). */
export function adultMatchReviewAllowed(p: any): boolean {
  return recordedAdultSelfConsent(p) && p.isActive === true &&
    p.status === "approved" && p.showOnPortal === true &&

    (["identity_checked","committee_verified"].includes(p.verificationStatus) || (openedWithoutApproval(p) && !["rejected","unable_to_verify"].includes(p.verificationStatus)));
}
export function adultPairReviewAllowed(a: any,b: any): boolean {
  return adultMatchReviewAllowed(a) && adultMatchReviewAllowed(b) &&
    differentPeople(a, b);
}
export function fieldReleaseAllowed(a: any,b: any,field: "photo" | "contact"): boolean {
  const key=field==="photo"?"photoVisibility":"contactVisibility";
  return adultPairReviewAllowed(a,b) &&
    a.privacyData?.[key]==="mutual_interest" && b.privacyData?.[key]==="mutual_interest";
}
