// Private administrative legal-service tracking only: never authorizes disclosure or assigns a lawyer.
export const legalReviewStates=["requested","consent_pending","contact_confirmed","in_progress","completed","declined","closed"] as const;
export function legalReviewAllowed(previous: string, next: string, requested: boolean, adultConsent: boolean, independentlyConfirmed: boolean): boolean {
  if(!legalReviewStates.some(s=>s===next)||previous===next)return false;
  if(next==="closed")return previous!=="closed";
  if(next==="declined")return ["requested","consent_pending","contact_confirmed","in_progress"].includes(previous);
  if(!requested||!adultConsent)return false;
  if(previous==="requested")return next==="consent_pending";
  if(previous==="consent_pending")return next==="contact_confirmed"&&independentlyConfirmed;
  if(previous==="contact_confirmed")return next==="in_progress"&&independentlyConfirmed;
  if(previous==="in_progress")return next==="completed"&&independentlyConfirmed;
  return false;
}
