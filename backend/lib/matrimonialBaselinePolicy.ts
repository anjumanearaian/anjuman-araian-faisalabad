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

// AEA-MAT-02 (owner decision 22 Dec 2026): the approved schedule may set any whole-rupee rate,
// including 0 (free), and an optional free period. It applies to NEW cases only; existing
// quotes and receipts never change silently (GOV-04).
export function validMatrimonialRates(member: unknown, nonMember: unknown): boolean {
  const ok=(n:unknown)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0 && n<=1000000000;
  return ok(member) && ok(nonMember);
}
export const karachiToday=(now=Date.now())=>new Date(now+5*3600000).toISOString().slice(0,10);
// A real calendar date (Asia/Karachi), not in the past and at most three years ahead.
export function validFreeUntil(value: unknown, today=karachiToday()): value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const t=Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)return false;
  const max=new Date(Date.parse(today+"T00:00:00Z")+3*366*86400000).toISOString().slice(0,10);
  return value>=today && value<=max;
}
export function freePeriodActive(freeUntil: unknown, today=karachiToday()): boolean {
  return typeof freeUntil==="string" && /^\d{4}-\d{2}-\d{2}$/.test(freeUntil) && today<=freeUntil;
}
// Who the free period covers: "members" = approved Anjuman members only (non-members still pay their rate);
// "all" = every new application. Records approved before this option existed mean "all".
export type FreeScope = "members" | "all";
export const freeScopeOf = (v: unknown): FreeScope => v === "members" ? "members" : "all";
// The single rule used for every new quote: free while the approved free period lasts (for those it covers), otherwise the rate.
export function matrimonialQuote(rates:{member:number;nonMember:number;freeUntil?:string|null;freeScope?:FreeScope}, isMember:boolean, today=karachiToday()){
  if(freePeriodActive(rates.freeUntil,today)&&(freeScopeOf(rates.freeScope)==="all"||isMember))return {fee:0,basis:"free_period" as const,freeUntil:rates.freeUntil as string};
  const fee=isMember?rates.member:rates.nonMember;
  return {fee,basis:fee===0?"free_rate" as const:isMember?"member_rate" as const:"non_member_rate" as const,freeUntil:null};
}
export function canApproveMatrimonialRate(actorId: string, role: string, proposerId: string, proposedBase: string, currentBase: string): boolean {
  return Boolean(actorId && proposerId && actorId!==proposerId && ["super_admin","finance_secretary"].includes(role) && proposedBase===currentBase);
}

// GOV-04/09/11: temporary single-office operation; disabled unless explicitly configured.
export function singleSuperAdminMode():boolean { return process.env.AEA_FINANCE_SINGLE_SUPER_ADMIN==="true"; }
export function canSingleOfficerReview(actorId:string|null,role:string,submitterId:string|null,reason:unknown,enabled=singleSuperAdminMode()):boolean {
  return Boolean(enabled&&actorId&&submitterId&&actorId===submitterId&&role==="super_admin"&&typeof reason==="string"&&reason.trim().length>=10&&reason.trim().length<=500);
}
