// GOV-04/05. Call inside the transaction after locking the candidate row for writes.
import type {Prisma} from "@prisma/client";
export const financeCleared=(status:unknown)=>["verified","received"].includes(String(status));
export function validAmount(n:unknown):n is number {
  return typeof n==="number" && Number.isSafeInteger(n) && n>0 && n<=1_000_000_000;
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
  if(!validAmount(p.feeAmount)||row.invalid||!Number.isSafeInteger(paid)||paid<0||paid>p.feeAmount||
    (financeCleared(p.paymentStatus)&&paid!==p.feeAmount))
    throw Object.assign(new Error("Reconcile the case with Finance before proceeding."),{status:409});
  return {paid,due:p.feeAmount-paid,fee:p.feeAmount};
}
