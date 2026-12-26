// GOV-04/05. Call inside the transaction after locking the candidate row for writes.
import type {Prisma} from "@prisma/client";
export const financeCleared=(status:unknown)=>["verified","received"].includes(String(status));
export function validAmount(n:unknown):n is number {
  return typeof n==="number" && Number.isSafeInteger(n) && n>0 && n<=1_000_000_000;
}
// A case fee may be 0 (free period or approved free rate). Positive amounts still use validAmount.
export function validFee(n:unknown):n is number {
  return typeof n==="number" && Number.isSafeInteger(n) && n>=0 && n<=1_000_000_000;
}
// Per-case revision: never below money already received, no change while a receipt is pending,
// 0 only when nothing has been paid. Raising a fee still requires the candidate's new acknowledgement.
export function caseFeeChangeError(next:unknown,current:number,paid:number,pendingReceipt:boolean,role:string,original:number,discountLimit:number):string|null{
  if(!validFee(next))return "Enter a whole-rupee fee from 0.";
  if(pendingReceipt)return "Resolve pending receipts before changing the fee.";
  if(next===current)return "The fee is unchanged.";
  if(next<paid)return "The fee cannot be lower than amounts already received.";
  // Owner decision 2026-12-22: waiving a case (fee 0) needs two people — Super Admin and Finance.
  if(next===0)return "Making a case free needs the two-person fee waiver (Super Admin and Finance).";
  if(role==="super_admin")return null;
  if(next>original)return "Only the Super Admin can raise a case fee.";
  if(!validAmount(discountLimit)||original-next>discountLimit)return "Outside delegated discount limit. Refer to Super Admin.";
  return null;
}
export function canPost(quote:number,paid:number,amount:number,currency:string){
  return currency==="PKR" && validAmount(quote) && Number.isSafeInteger(paid) && paid>=0 &&
    validAmount(amount) && amount<=quote-paid;
}
export function closureAllowed(due:number,role:string,confirmed:boolean,reason:string){
  return due===0 || (validAmount(due)&&role==="super_admin"&&confirmed&&reason.trim().length>=5);
}
export async function account(tx:Prisma.TransactionClient,p:{id:string;feeAmount:number;paymentStatus:string}){
  const [row]=await tx.$queryRaw<{paid:number;invalid:number}[]>`
    SELECT COALESCE(sum(f.amount),0)::float8 paid,
      count(*) FILTER (WHERE f.id IS NULL OR f.status<>'posted' OR f.direction<>'credit'
        OR f.amount<=0 OR f.amount<>trunc(f.amount))::int invalid
    FROM "PaymentSubmission" s LEFT JOIN "FinanceTransaction" f ON f.id=s."financeTransactionId"
    WHERE s."sourceType"='matrimonial' AND s."sourceRecordId"=${p.id} AND s.status='approved'`;
  const paid=row.paid===0 && financeCleared(p.paymentStatus)?p.feeAmount:row.paid;
  if(p.feeAmount===0){
    // Free case: any recorded money must be corrected (refund or fee revision) by Finance first.
    if(row.invalid||row.paid!==0)throw Object.assign(new Error("The fee and the payment on this file do not match. Please ask the office to correct it."),{status:409});
    return {paid:0,due:0,fee:0};
  }
  if(!validAmount(p.feeAmount)||row.invalid||!Number.isSafeInteger(paid)||paid<0||paid>p.feeAmount||
    (financeCleared(p.paymentStatus)&&paid!==p.feeAmount))
    throw Object.assign(new Error("The fee and the payment on this file do not match. Please ask the office to correct it."),{status:409});
  return {paid,due:p.feeAmount-paid,fee:p.feeAmount};
}
