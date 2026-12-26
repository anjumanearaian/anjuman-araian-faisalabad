import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {legalDirectoryMayReview,legalCredentialCurrent} from "./legalDirectoryPolicy";
type Officer={id:string;role:string};
type Entry={id:string;version:string;name:string;authority:string;registration:string;phone?:string;city?:string;evidenceRef:string;checkedOn:string;reviewBy:string;status:string;proposer:string};
type Proposal={action:"lawyer_propose";name:string;authority:string;registration:string;phone?:string;city?:string;evidenceRef:string;credentialChecked:true;checkedOn:string;reviewBy:string;version:string};
type Review={action:"lawyer_approve"|"lawyer_suspend";entryId:string;entryVersion:string;version:string;reason:string};
const conflict=(msg:string)=>Object.assign(new Error(msg),{status:409});
const today=()=>new Date(Date.now()+18000000).toISOString().slice(0,10);
export async function legalDirectory(tx:Prisma.TransactionClient){
 const rows=await tx.$queryRaw<{id:string;details:any}[]>`SELECT id,details FROM "MatrimonialAuditLog" WHERE action='lawyer_directory_v1' ORDER BY "createdAt" DESC,id DESC`;
 const entries=new Map<string,Entry>();for(const row of rows){const e=row.details?.entry as Entry;if(!e?.id)throw conflict("Directory audit invalid.");if(!entries.has(e.id))entries.set(e.id,{...e,version:row.id});}
 return {version:rows[0]?.id||"baseline-v1",entries:[...entries.values()].map(e=>({...e,current:e.status==="verified"&&legalCredentialCurrent(e.reviewBy,today())}))};
}
export async function updateLegalDirectory(tx:Prisma.TransactionClient,who:Officer,input:Proposal|Review){
 if(!who.id||!["admin","super_admin"].includes(who.role))throw Object.assign(new Error("Admin access required."),{status:403});
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1403)`;
 const directory=await legalDirectory(tx);if(directory.version!==input.version)throw conflict("Directory changed; reload.");
 let entry:Omit<Entry,"version">;let reason:string;
 if(input.action==="lawyer_propose"){
  const now=today();if(!legalCredentialCurrent(input.checkedOn,input.checkedOn)||input.checkedOn>now||!legalCredentialCurrent(input.reviewBy,now)||input.reviewBy<input.checkedOn)throw conflict("Enter actual credential check and review dates.");
  const authority=input.authority.trim(),registration=input.registration.trim();
  if(directory.entries.some(e=>e.authority.toLowerCase()===authority.toLowerCase()&&e.registration.toLowerCase()===registration.toLowerCase()&&e.status!=="suspended"))throw conflict("Credential already recorded; review existing entry.");
  entry={id:randomUUID(),name:input.name.trim(),authority,registration,...(input.phone?{phone:input.phone}:{}),...(input.city?{city:input.city}:{}),evidenceRef:input.evidenceRef,checkedOn:input.checkedOn,reviewBy:input.reviewBy,status:"pending",proposer:who.id};reason="Office credential check submitted";
 }else{
  const current=directory.entries.find(e=>e.id===input.entryId);if(!current||current.version!==input.entryVersion)throw conflict("Entry changed; reload.");
  if(input.action==="lawyer_approve"&&(!legalDirectoryMayReview(who.role,who.id,current.proposer,current.status)||!legalCredentialCurrent(current.reviewBy,today())))throw conflict("A different authorized administrator must verify current evidence.");
  if(input.action==="lawyer_suspend"&&current.status==="suspended")throw conflict("Already suspended.");
  const {version:_,current:__,...stored}=current;entry={...stored,status:input.action==="lawyer_approve"?"verified":"suspended"};reason=input.reason;
 }
 await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorRole",details,"createdAt") VALUES ('lawyer_directory_v1',${who.id},${who.role},${JSON.stringify({entry,reason,externalVerification:false})}::jsonb,clock_timestamp())`;
 return legalDirectory(tx);
}
