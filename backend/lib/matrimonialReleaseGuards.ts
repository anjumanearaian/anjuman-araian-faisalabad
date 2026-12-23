// GOV-03/04/09: fail closed until the audited fee adjustment and installment workflow is available.
export function exactMatrimonialFeePayment(quote: unknown, amount: unknown, currency: unknown): boolean {
  return typeof quote === "number" && Number.isSafeInteger(quote) && quote > 0 &&
    typeof amount === "number" && Number.isSafeInteger(amount) && amount === quote && currency === "PKR";
}
export const VERIFICATION_STATES = ["unverified","pending","identity_checked","committee_verified","unable_to_verify","rejected"] as const;
export function verificationChangeError(previous: unknown, requested: unknown, payment: unknown, consent: unknown, adult: boolean, note: unknown, previousNote: unknown): string | null {
  if (requested === undefined || requested === previous) return null;
  if (!(VERIFICATION_STATES as readonly unknown[]).includes(requested)) return "Unknown verification status.";
  if (typeof note !== "string" || note.trim().length < 5 || note.trim() === String(previousNote ?? "").trim()) return "Record new official verification remarks before changing the status.";
  if (["identity_checked","committee_verified"].includes(String(requested)) && (consent !== true || !adult)) return "Official verification requires adult eligibility and candidate consent.";
  return null;
}

// MAT-APP-01 / GOV-03/04/09/11: require the current stored record, not a
// checkbox, requested payment state or a status supplied by the browser.
export function sameCandidateRevision(expected: unknown, stored: unknown): boolean {
  if (typeof expected !== "string" || !expected.trim() || !stored) return false;
  const a = new Date(expected).getTime(), b = new Date(stored as string | Date).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && a === b;
}
export function storedApprovalBlockers(profile: any, selfConsentRecorded: boolean): string[] {
  const issues:string[]=[];
  if(!["pending","partial","submitted","received","verified","rejected"].includes(profile?.paymentStatus))issues.push("Resolve unknown financial state. No waiver permitted.");
  if (profile?.isActive !== true) issues.push("Active candidate record required.");
  if (!selfConsentRecorded) issues.push(profile?.applicationSource==="guardian_service" ? "The family's declaration for this candidate is missing, or the candidate refused." : "Recorded adult candidate self-consent required. Representative or office-reported consent needs separate verification.");
  if (!["identity_checked","committee_verified"].includes(profile?.verificationStatus)) issues.push("Complete official identity verification first.");
  for (const [key,label] of [["name","name"],["city","city"],["education","education"],["profession","profession"],["contact","private contact"]]) {
    if (typeof profile?.[key]!=="string" || !profile[key].trim()) issues.push("Required "+label+" is missing.");
  }
  return issues;
}
