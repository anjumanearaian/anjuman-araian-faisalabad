// GOV-03/04/09: a collection switch cannot override clearance or adult/consent gates.
export const advanceFeeStages=["document_review","office_processing"] as const;
export type AdvanceFeeStage=typeof advanceFeeStages[number];
export function advanceFeeStage(value:unknown):AdvanceFeeStage {
  if(value===undefined||value===null)return "office_processing";
  if(value==="document_review"||value==="office_processing")return value;
  throw Object.assign(new Error("Invalid approved advance fee stage."),{status:409});
}
export function advanceFeeBlocksReview(mandatory:boolean,stage:AdvanceFeeStage,payment:unknown,outcome:string,step:string):boolean {
  if(!mandatory||outcome!=="follow_up"||["received","verified"].includes(String(payment)))return false;
  // Receiving documents, payment review, consent and closure remain independent.
  return (stage==="document_review"&&step==="check_documents")||["review_preferences","contact_candidate","review_introduction"].includes(step);
}
