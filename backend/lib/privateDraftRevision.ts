// GOV-03/09: explicit client revision prevents blind replacement of private drafts.
export function validDraftRevision(value: unknown): boolean {
  if(value===null)return true;
  if(typeof value!=="string")return false;
  const timestamp=Date.parse(value);
  return Number.isFinite(timestamp)&&new Date(timestamp).toISOString()===value;
}
export function draftRevisionMatches(expected: unknown,current: Date|null): boolean {
  return validDraftRevision(expected)&&(current===null?expected===null:expected===current.toISOString());
}
export function privateDraftProfileId(formType: string): string|null {
  if(formType==="matrimonial:new")return "";
  const match=/^matrimonial:([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(formType);
  return match?match[1]:null;
}
