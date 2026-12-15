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

export function validMatrimonialRates(member: unknown, nonMember: unknown): boolean {
  return typeof member==="number" && Number.isSafeInteger(member) && member>0 && member<=1000000000 &&
    typeof nonMember==="number" && Number.isSafeInteger(nonMember) && nonMember>0 && nonMember<=1000000000;
}
export function canApproveMatrimonialRate(actorId: string, role: string, proposerId: string, proposedBase: string, currentBase: string): boolean {
  return Boolean(actorId && proposerId && actorId!==proposerId && ["super_admin","finance_secretary"].includes(role) && proposedBase===currentBase);
}

// GOV-04/09/11: temporary single-office operation; disabled unless explicitly configured.
export function singleSuperAdminMode():boolean { return process.env.AEA_FINANCE_SINGLE_SUPER_ADMIN==="true"; }
export function canSingleOfficerReview(actorId:string|null,role:string,submitterId:string|null,reason:unknown,enabled=singleSuperAdminMode()):boolean {
  return Boolean(enabled&&actorId&&submitterId&&actorId===submitterId&&role==="super_admin"&&typeof reason==="string"&&reason.trim().length>=10&&reason.trim().length<=500);
}
