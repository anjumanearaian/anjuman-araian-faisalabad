// AEA-MAT-FINAL-01 / GOV-03/04: approved baseline rates for NEW cases only.
// A versioned, finance-approved dynamic policy and case-specific adjustments remain separate.
export const MATRIMONIAL_DEFAULT_FEE = Object.freeze({ member: 5000, non_member: 15000 });
export function matrimonialInitialFee(isMember: boolean, existingFee?: number | null): number {
  return existingFee ?? (isMember ? MATRIMONIAL_DEFAULT_FEE.member : MATRIMONIAL_DEFAULT_FEE.non_member);
}
export function isAdultCandidateAge(age: unknown): boolean {
  const value = String(age ?? "").trim();
  return /^\d{2,3}$/.test(value) && Number(value) >= 18 && Number(value) <= 110;
}
