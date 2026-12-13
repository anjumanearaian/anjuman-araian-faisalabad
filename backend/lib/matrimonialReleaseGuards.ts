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
  if (["identity_checked","committee_verified"].includes(String(requested)) && (!["received","verified"].includes(String(payment)) || consent !== true || !adult)) return "Official verification requires cleared finance, adult eligibility and candidate consent.";
  return null;
}
