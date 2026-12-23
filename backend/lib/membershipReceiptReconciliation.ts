import { canonicalMembershipType, isOverseasCategory } from "./membershipCategory";
import { findFee, readMembershipFees, type MembershipFee } from "./membershipFees";
import { currentMembershipFees, feesInForceSince } from "./membershipFeeSchedule";
// GOV-03/04/05/09/11/14/15: correct one explicitly confirmed full-value posted receipt.
/** Receipt head, amount and currency for a category, always from the approved fee list (Patron is an old closed category). */
export function membershipPayment(type: string, tiers: MembershipFee[] = readMembershipFees(null)) {
  const key = canonicalMembershipType(type) || "ordinary";
  if (key === "patron") return { category: "Patron Membership Fee", amount: 25000, currency: "PKR" };
  const tier = findFee(tiers, key) || findFee(tiers, "ordinary")!;
  return { category: tier.incomeHead, amount: tier.amount || 0, currency: tier.currency };
}

export function parseAmount(fee: string) {
  const match = String(fee || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}




 
export const membershipCategoryByReceipt: Readonly<Record<string,string>> = Object.freeze({"Annual Membership Fee":"ordinary","Life Membership Fee":"life","Patron Membership Fee":"patron","Overseas Membership Fee":"overseas","Overseas Life Membership Fee":"overseas_life"});
/** The same map with the categories the office added. */
export const receiptCategories = (tiers: MembershipFee[]): Record<string,string> => ({...membershipCategoryByReceipt,...Object.fromEntries(tiers.map(t=>[t.incomeHead,t.type]))});
type Receipt = {id:string;amount:number;category:string;receiptNo:string|null};
type Payment = {status:string;financeTransactionId:string|null;sourceType:string;sourceRecordId:string|null;memberId:string|null};
type Current = {id:string;status:string;paymentStatus:string;membershipType:string};
type Decision = {ok:true;data:{membershipType:string;paymentStatus?:"verified"}}|{ok:false;error:string};
export function planPostedReceiptCorrection(current:Current,type:string,receiptId:string,fee:number|null,receipts:Receipt[],payments:Payment[],heads:Readonly<Record<string,string>>=membershipCategoryByReceipt):Decision{
 const fail=(error:string):Decision=>({ok:false,error});
 if(!["pending","approved"].includes(current.status)||current.paymentStatus==="recorded")return fail("Only active non-historical Pending or Approved members are eligible.");
 if(!Object.values(heads).includes(type)||!fee||!Number.isFinite(fee)||fee<=0)return fail("This category requires separate currency or fee reconciliation.");
 const receipt=receipts[0];
 if(receipts.length!==1||!receipt||receipt.id!==receiptId||!receipt.receiptNo||heads[receipt.category]!==type||Number(receipt.amount)!==fee)
  return fail("A single, member-linked, posted full-value receipt for the selected category is required. Renewals, installments and multiple receipts require separate Finance reconciliation.");
 const approved=payments.filter(p=>p.status==="approved");
 if(payments.some(p=>p.status==="pending"||(p.financeTransactionId!==null&&p.status!=="approved"))||approved.length>1||approved.some(p=>p.financeTransactionId!==receiptId||p.sourceType!=="membership"||p.sourceRecordId!==current.id||(p.memberId!==null&&p.memberId!==current.id)))
  return fail("Conflicting payment submissions require Finance reconciliation.");
 if(["received","verified"].includes(current.paymentStatus))return {ok:true,data:{membershipType:type}};
 if(["pending","submitted"].includes(current.paymentStatus)&&approved.length===1)return {ok:true,data:{membershipType:type,paymentStatus:"verified"}};
 return fail("Existing payment verification or an approved submission linked to this exact receipt is required.");
}
export async function membershipFeeReview(db:any,id:string,type:string){
 const tiers=await currentMembershipFees(db),tier=findFee(tiers,type);
 const member=await db.member?.findUnique?.({where:{id},select:{createdAt:true}});
 // A fee change never makes an earlier correct payment look short: the fee in force since the member applied also counts.
 const accepted=isOverseasCategory(type)?[]:await feesInForceSince(db,type,member?.createdAt||null,tier);
 const fee=isOverseasCategory(type)?null:type==="patron"?25000:tier?.amount||null;
 if(type==="patron"&&fee)accepted.push(fee);
 const heads=Object.keys(receiptCategories(tiers));
 const rows=await db.financeTransaction.findMany({where:{memberId:id,status:"posted",direction:"credit",type:"revenue",category:{in:heads}},orderBy:[{transactionDate:"desc"},{createdAt:"desc"}],take:20,select:{id:true,amount:true,category:true,receiptNo:true,transactionDate:true,updatedAt:true}});
 const latest=rows[0]||null,matching=rows.find((x:any)=>x.category===membershipPayment(type,tiers).category)||null;
 const exactFull=Boolean(matching&&accepted.includes(Number(matching.amount)));
 return {rows,label:tier?.name||type,fee,acceptedFee:exactFull?Number(matching.amount):fee,receiptHeads:receiptCategories(tiers),currency:isOverseasCategory(type)?"USD":"PKR",latest,matching,exactFull};
}

export async function postedReceiptDecision(db:any,current:Current,type:string,receiptId:string){
 const review=await membershipFeeReview(db,current.id,type);
 const payments=await db.$queryRaw`SELECT status,"financeTransactionId","sourceType","sourceRecordId","memberId" FROM "PaymentSubmission" WHERE ("sourceType"='membership' AND "sourceRecordId"=${current.id}) OR "financeTransactionId"=${receiptId}`;
 return planPostedReceiptCorrection(current,type,receiptId,review.acceptedFee,review.rows,payments,review.receiptHeads);
}
// AEA-068 (GOV-02/04/05): one category decision, applied consistently to every record that
// carries the membership category. The posted ledger receipt is authoritative for an
// approved/linked submission; a still-pending submission takes the new expected fee; the
// member's application draft follows the canonical Member record. Finance ledger rows are
// never written here. PaymentSubmission changes are recorded by its existing audit trigger
// (no updatedAt write: that column exists in production but not in the Prisma schema).
export async function syncMembershipCategoryRecords(db:any,memberId:string,authUserId:string|null,type:string){
 const ledger=await db.$executeRaw`UPDATE "PaymentSubmission" p SET category=f.category, amount=f.amount
  FROM "FinanceTransaction" f WHERE p."sourceType"='membership' AND p."sourceRecordId"=${memberId} AND p."financeTransactionId"=f.id
  AND (p.category IS DISTINCT FROM f.category OR p.amount IS DISTINCT FROM f.amount::double precision)`;
 const fee=membershipPayment(type,await currentMembershipFees(db));
 const pending=await db.$executeRaw`UPDATE "PaymentSubmission" SET category=${fee.category}, amount=${fee.amount}, currency=${fee.currency}
  WHERE "sourceType"='membership' AND "sourceRecordId"=${memberId} AND status='pending' AND "financeTransactionId" IS NULL
  AND (category IS DISTINCT FROM ${fee.category} OR amount IS DISTINCT FROM ${fee.amount})`;
 let draft=0;
 if(authUserId)draft=await db.$executeRaw`UPDATE "FormDraft" SET data=jsonb_set(data::jsonb,'{membershipType}',to_jsonb(${type}::text),true), "updatedAt"=CURRENT_TIMESTAMP
  WHERE "authUserId"=${authUserId} AND "formType"='membership' AND jsonb_typeof(data::jsonb)='object' AND (data::jsonb->>'membershipType') IS DISTINCT FROM ${type}`;
 return {ledger:Number(ledger),pending:Number(pending),draft:Number(draft)};
}

// GOV-04/05: the database trigger that queues a new payment proof knows only the first four categories and their first
// prices. In the same transaction, the waiting payment takes the approved head, amount and currency. Never a posted one.
export async function setPendingMembershipFee(db:any,memberId:string,type:string){
 const fee=membershipPayment(type,await currentMembershipFees(db));
 return db.$executeRaw`UPDATE "PaymentSubmission" SET category=${fee.category}, amount=${fee.amount}, currency=${fee.currency}
  WHERE "sourceType"='membership' AND "sourceRecordId"=${memberId} AND status='pending' AND "financeTransactionId" IS NULL
  AND (category IS DISTINCT FROM ${fee.category} OR amount IS DISTINCT FROM ${fee.amount} OR currency IS DISTINCT FROM ${fee.currency})`;
}
export async function applyPostedReceiptCorrection(db:any,current:Current&{updatedAt:Date;authUserId:string|null},type:string,receiptId:string,who:{id:string|null;name:string;role:string},reason:string,expectedReceiptUpdatedAt?:string){
 if(expectedReceiptUpdatedAt){
  const [locked]=await db.$queryRaw`SELECT "updatedAt" FROM "FinanceTransaction" WHERE id=${receiptId} FOR UPDATE`;
  if(!locked||new Date(locked.updatedAt).getTime()!==new Date(expectedReceiptUpdatedAt).getTime())throw Object.assign(new Error("Receipt changed. Refresh before correction."),{status:409});
 }
 const plan=await postedReceiptDecision(db,current,type,receiptId);
 if(!plan.ok)throw Object.assign(new Error(plan.error),{status:409});
 if(current.membershipType===type&&!plan.data.paymentStatus){
  // Member already shows the right category: still bring the payment queue and draft into line.
  const sync=await syncMembershipCategoryRecords(db,current.id,current.authUserId,type);
  return sync.ledger+sync.pending+sync.draft>0;
 }
 const saved=await db.member.updateMany({where:{id:current.id,updatedAt:current.updatedAt,membershipType:current.membershipType},data:plan.data});
 if(saved.count!==1)throw Object.assign(new Error("Member changed. Refresh before correction."),{status:409});
 await syncMembershipCategoryRecords(db,current.id,current.authUserId,type);
 if(plan.data.paymentStatus&&current.authUserId)await db.formDraft.updateMany({where:{authUserId:current.authUserId,formType:"membership"},data:{paymentStatus:plan.data.paymentStatus}});
 await db.$executeRaw`INSERT INTO "MemberAuditLog" ("memberId","action","actorAdminId","actorName","actorRole","reason","beforeData","afterData")
  VALUES (${current.id},'posted_receipt_category_corrected',${who.id},${who.name},${who.role},${reason},
  ${JSON.stringify({membershipType:current.membershipType,paymentStatus:current.paymentStatus,status:current.status})}::jsonb,
  ${JSON.stringify({...plan.data,paymentStatus:plan.data.paymentStatus||current.paymentStatus,status:current.status,financeTransactionId:receiptId})}::jsonb)`;
 return true;
}

// GOV-04: a payment proof added while the office creates a member also waits in Finance, with the approved head and amount.
// (The database trigger only sees a proof that is changed later.) Recorded old payments and verified ones are not queued.
export async function queueOfficeProof(db:any,member:{id:string;fullName:string;membershipType:string;paymentStatus:string;paymentProofUrl:string|null}){
 if(!member.paymentProofUrl||!["pending","submitted"].includes(member.paymentStatus))return;
 const [store]=await db.$queryRaw`SELECT to_regclass('"PaymentSubmission"') IS NOT NULL AS ready`;
 const fee=membershipPayment(member.membershipType,await currentMembershipFees(db));
 if(!store?.ready||!fee.amount)return;
 await db.$executeRaw`INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId","sourceKey","memberId","payerName","senderName","category","amount","currency","proofUrl","supportingDocuments","description","status")
  VALUES ('membership',${member.id},${"membership-registration:"+member.id},${member.id},${member.fullName},${member.fullName},${fee.category},${fee.amount},${fee.currency},${member.paymentProofUrl},'[]','Payment proof added by the office with the new member; finance verification required before ledger posting.','pending')
  ON CONFLICT ("sourceKey") DO NOTHING`;
}
