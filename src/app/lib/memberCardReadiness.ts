// Admin-only presentation of the existing server publication gates; no authorization granted here.
export function memberCardReadiness(m:{missingMembershipFields?:string[];memberNo?:string;status?:string;isArchived?:boolean;dob?:string;showOnWeb?:boolean;visibility?:string},now=new Date()){
 if(m.isArchived || m.status!=="approved")return "Membership approval required";
 if(m.missingMembershipFields?.length)return "Required: "+m.missingMembershipFields.join(", ");
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,55}$/.test(m.memberNo||""))return "Valid member code required";
 const match=String(m.dob||"").match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
 if(!match)return "Verified adult date of birth required";
 const y=Number(match[1]),month=Number(match[2]),d=Number(match[3]),date=new Date(Date.UTC(y,month-1,d));
 if(y<1900||date.getUTCFullYear()!==y||date.getUTCMonth()!==month-1||date.getUTCDate()!==d||date>new Date(Date.UTC(now.getUTCFullYear()-18,now.getUTCMonth(),now.getUTCDate())))return "Verified adult date of birth required";
 if(!m.showOnWeb&&m.visibility!=="public")return "Public sharing permission required";
 return "Eligible for public card";
}
