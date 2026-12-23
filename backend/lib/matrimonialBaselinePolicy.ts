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
// Who the free period covers. Records approved before this option existed mean "all".
export type FreeScope = "members" | "non_members" | "all";
export const freeScopeOf = (v: unknown): FreeScope => v === "members" || v === "non_members" ? v : "all";
type FreePlan = {freeUntil?:string|null;freeFrom?:string|null;freeOpen?:boolean};
/** Free now: started, and either open until further orders or not yet past its last day (Pakistan date). */
export const freeRunning = (r: FreePlan, today=karachiToday()): boolean => (!r.freeFrom||today>=r.freeFrom)&&(r.freeOpen===true||freePeriodActive(r.freeUntil,today));
/** Approved, but the start date has not come yet. */
export const freeScheduled = (r: FreePlan, today=karachiToday()): boolean => Boolean(r.freeFrom&&today<r.freeFrom&&(r.freeOpen===true||freePeriodActive(r.freeUntil,today)));
export const freeCovers = (scope: unknown, isMember: boolean): boolean => { const s=freeScopeOf(scope); return s==="all"||(s==="members")===isMember; };
// The single rule used for every new quote: free while the approved free period lasts (for those it covers), otherwise
// the normal rate. The normal rates are never overwritten, so they return by themselves when the free period ends.
export function matrimonialQuote(rates:{member:number;nonMember:number;freeScope?:FreeScope}&FreePlan, isMember:boolean, today=karachiToday()){
  if(freeRunning(rates,today)&&freeCovers(rates.freeScope,isMember))return {fee:0,basis:"free_period" as const,freeUntil:rates.freeOpen?null:rates.freeUntil as string};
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
