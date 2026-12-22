import { isAdultCandidateAge } from "./matrimonialBaselinePolicy";
import { isGuardianRelation } from "./matrimonialGuardian";

// GOV-03/09; interim restriction, NOT independent identity/consent evidence.
// Legacy representative and office-origin records remain stored but cannot be
// activated by a relative's checkbox. A reviewed delegation registry is required.
// A file sent by a relative counts only after an officer spoke to the adult candidate and recorded "agreed".
// profileData.officeConsent is written by the server alone (see matrimonialGuardian.ts).
export function officeConfirmedConsent(p: any): boolean {
  const c = p?.profileData && typeof p.profileData === "object" ? p.profileData.officeConsent : null;
  return Boolean(p && typeof p.authUserId === "string" && p.authUserId.trim() &&
    p.applicationSource === "guardian_service" && isGuardianRelation(p.relationToCandidate) &&
    c?.agreed === true && c.by && Number.isFinite(Date.parse(c.at)) &&
    p.candidateConsent === true && p.candidateConsentAt && isAdultCandidateAge(p.age));
}
export function recordedAdultSelfConsent(p: any): boolean {
  return officeConfirmedConsent(p) || Boolean(p && typeof p.authUserId === "string" && p.authUserId.trim() &&
    p.relationToCandidate === "Self" && p.applicationSource === "self_service" &&
    p.candidateConsent === true && p.candidateConsentAt &&
    Number.isFinite(new Date(p.candidateConsentAt).getTime()) &&
    isAdultCandidateAge(p.age));
}
export function adultMatchReviewAllowed(p: any): boolean {
  return recordedAdultSelfConsent(p) && p.isActive === true &&
    p.status === "approved" && p.showOnPortal === true &&

    ["identity_checked","committee_verified"].includes(p.verificationStatus);
}
export function adultPairReviewAllowed(a: any,b: any): boolean {
  return adultMatchReviewAllowed(a) && adultMatchReviewAllowed(b) &&
    a.id !== b.id && a.authUserId !== b.authUserId;
}
export function fieldReleaseAllowed(a: any,b: any,field: "photo" | "contact"): boolean {
  const key=field==="photo"?"photoVisibility":"contactVisibility";
  return adultPairReviewAllowed(a,b) &&
    a.privacyData?.[key]==="mutual_interest" && b.privacyData?.[key]==="mutual_interest";
}
