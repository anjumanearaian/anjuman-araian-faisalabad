// GOV-03/04/09: a collection switch cannot override clearance or adult/consent gates.
// contact_closure (owner decision 2026-12-22): registration, review and matching stay free; contact details
// are shared and the file is closed only after Finance verifies the fee.
export const advanceFeeStages=["document_review","office_processing","contact_closure"] as const;
export type AdvanceFeeStage=typeof advanceFeeStages[number];
export function advanceFeeStage(value:unknown):AdvanceFeeStage {
  if(value===undefined||value===null)return "office_processing";
  if(value==="document_review"||value==="office_processing"||value==="contact_closure")return value;
  throw Object.assign(new Error("Invalid approved advance fee stage."),{status:409});
}
// AEA-MAT-03 (owner decision): when the approved schedule makes the fee compulsory, a case with a
// fee above 0 cannot be approved or shown for matching until Finance has verified the payment.
export function mandatoryFeeOutstanding(mandatory:boolean,fee:unknown,payment:unknown):boolean {
  return mandatory===true && typeof fee==="number" && fee>0 && !["received","verified"].includes(String(payment));
}
export const MANDATORY_FEE_MESSAGE="The fee is compulsory: Finance must verify the payment before this profile can be approved or shown.";
export function advanceFeeBlocksReview(mandatory:boolean,stage:AdvanceFeeStage,payment:unknown,outcome:string,step:string):boolean {
  if(!mandatory||stage==="contact_closure"||outcome!=="follow_up"||["received","verified"].includes(String(payment)))return false;
  // Receiving documents, payment review, consent and closure remain independent.
  return (stage==="document_review"&&step==="check_documents")||["review_preferences","contact_candidate","review_introduction"].includes(step);
}

/** Approval / portal visibility waits for payment only in the earlier stages, never in contact_closure. */
export function feeBlocksApproval(rate:{mandatoryAdvance:boolean;advanceStage?:string}):boolean {
  return rate.mandatoryAdvance===true && rate.advanceStage!=="contact_closure";
}
/** In contact_closure, contact details stay hidden until both candidates' fees (if any) are verified. */
export function contactHeldForFee(rate:{mandatoryAdvance:boolean;advanceStage?:string},a:{feeAmount?:unknown;paymentStatus?:unknown},b:{feeAmount?:unknown;paymentStatus?:unknown}):boolean {
  if(rate.mandatoryAdvance!==true||rate.advanceStage!=="contact_closure")return false;
  return mandatoryFeeOutstanding(true,a.feeAmount,a.paymentStatus)||mandatoryFeeOutstanding(true,b.feeAmount,b.paymentStatus);
}
export const CONTACT_FEE_MESSAGE="Contact details are shared once the matrimonial fee is verified by Finance.";
