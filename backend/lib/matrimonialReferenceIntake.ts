// GOV-03/09: applicant-entered references are declarations, never proof of identity.
// No membership directory lookup or third-party data enrichment in this intake helper.
export function normalizeReferenceIntake(input: unknown) {
  if (!Array.isArray(input) || input.length < 2 || input.length > 8) throw Object.assign(new Error("Provide two to eight references."), {status:400});
  const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0,max);
  const seen = new Set<string>();
  return input.map((r: any, index: number) => {
    const ref = {name:clean(r?.name,180),profession:clean(r?.profession,180),phone:clean(r?.phone,35),city:clean(r?.city,180),address:clean(r?.address,500),relationship:clean(r?.relationship,100)};
    const digits = ref.phone.replace(/\D/g,"");
    if (!ref.name || !ref.profession || digits.length < 10 || digits.length > 15 || (!ref.city && !ref.address)) throw Object.assign(new Error("Reference " + (index+1) + " is incomplete."),{status:400});
    const key = digits.slice(-10);
    if (seen.has(key)) throw Object.assign(new Error("References must have distinct phone numbers."),{status:400});
    seen.add(key);
    return {...ref, verificationStatus:"unverified",memberVerified:false,verifiedAt:null};
  });
}

// Existing verification evidence is server-owned. Until the official per-reference
// revision workflow is implemented, changing a reviewed declaration fails closed.
export function referenceIntakeUpdate(input: unknown, previous: unknown) {
  const next = normalizeReferenceIntake(input);
  if (!Array.isArray(previous) || !previous.length) return next;
  const protectedKeys = ["verifiedAt","memberVerified","memberId","memberNo","memberName","memberPhone","memberCity","verifiedBy","verificationNote","verificationEvidence","officialRemarks","verificationHistory"];
  const protectedRecord = previous.some((r:any) => protectedKeys.some(k => Boolean(r?.[k])) || (r?.verificationStatus && r.verificationStatus !== "unverified"));
  if (!protectedRecord) return next;
  const keys = ["name","profession","phone","city","address","relationship"] as const;
  const same = previous.length === next.length && previous.every((r:any,i:number)=>keys.every(k=>String(r?.[k] ?? "").trim()===next[i][k]));
  if (!same) throw Object.assign(new Error("Reviewed reference records require an authorized revision. Existing evidence has been preserved."), {status:409});
  return previous;
}
