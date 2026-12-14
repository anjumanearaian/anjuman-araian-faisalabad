// GOV-03/09: human-verified professional credentials only, not automated accreditation.
export function legalDirectoryMayReview(role:string,actor:string,proposer:string,status:string):boolean {
 return ["admin","super_admin"].includes(role)&&Boolean(actor&&proposer)&&actor!==proposer&&status==="pending";
}
export function legalCredentialCurrent(validUntil:string,today:string):boolean{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(validUntil))return false;
 const time=Date.parse(validUntil+"T00:00:00Z");
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===validUntil&&validUntil>=today;
}
