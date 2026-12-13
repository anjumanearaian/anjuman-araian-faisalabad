import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {defaultVerificationLabels,validRegistryLabel,labelMayDescribe,VerificationLabel} from "./verificationLabelPolicy";
type Actor={id:string;role:string};
type Row={id:string;details:any};
const conflict=(msg:string)=>Object.assign(new Error(msg),{status:409});
export async function verificationRegistry(tx:Prisma.TransactionClient){
 const rows=await tx.$queryRaw<Row[]>`SELECT id,details FROM "MatrimonialAuditLog" WHERE action='verification_label_registry_v1' ORDER BY "createdAt" DESC,id DESC`; 
 const labels=new Map(defaultVerificationLabels.map(v=>[v.id,{...v}]));
 for(const row of rows.slice().reverse()){const label=row.details?.label as VerificationLabel;if(!label||!validRegistryLabel(label,labels.get(label.id)))throw conflict("Invalid registry history; office review required.");labels.set(label.id,label);}
 return {version:rows[0]?.id||"baseline-v1",labels:[...labels.values()].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))};
}
export async function saveVerificationLabel(tx:Prisma.TransactionClient,actor:Actor,input:{version:string;labelId?:string;canonical:string;en:string;ur:string;order:number;active:boolean;reason:string}){
 if(!actor.id||!["admin","super_admin"].includes(actor.role))throw Object.assign(new Error("Registry administration requires Admin access."),{status:403});
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1402)`;
 const registry=await verificationRegistry(tx);if(registry.version!==input.version)throw conflict("Registry changed. Reload before editing.");
 const previous=input.labelId?registry.labels.find(v=>v.id===input.labelId):undefined;
 if(input.labelId&&!previous)throw conflict("Existing label not found.");
 const label={id:previous?.id||randomUUID(),canonical:input.canonical,en:input.en.trim(),ur:input.ur.trim(),order:input.order,active:input.active};
 if(!validRegistryLabel(label,previous)||input.reason.trim().length<5)throw conflict("Invalid label or attempted canonical state change.");
 // Keep at least one active label for every canonical state.
 if(!label.active&&previous?.active&&!registry.labels.some(v=>v.id!==label.id&&v.canonical===label.canonical&&v.active))throw conflict("Keep at least one active label for this state.");
 await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorRole",details,"createdAt") VALUES ('verification_label_registry_v1',${actor.id},${actor.role},${JSON.stringify({label,reason:input.reason,previous:previous||null})}::jsonb,clock_timestamp())`;
 return verificationRegistry(tx);
}
export async function assignVerificationLabel(tx:Prisma.TransactionClient,actor:Actor,caseId:string,input:{labelId:string;registryVersion:string;caseVersion:string;reason:string}){
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1402)`;
 const registry=await verificationRegistry(tx);if(registry.version!==input.registryVersion)throw conflict("Registry changed. Reload.");
 const [profile]=await tx.$queryRaw<{verificationStatus:string;isActive:boolean}[]>`SELECT "verificationStatus","isActive" FROM "Matrimonial" WHERE id=${caseId} FOR UPDATE`;
 const [last]=await tx.$queryRaw<Row[]>`SELECT id,details FROM "MatrimonialAuditLog" WHERE "profileId"=${caseId} AND action='verification_label_assigned_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
 const label=registry.labels.find(v=>v.id===input.labelId);
 if(!actor.id||!profile?.isActive||!label||!labelMayDescribe(label,profile.verificationStatus)||(last?.id||"")!==input.caseVersion||input.reason.trim().length<5)throw conflict("Label assignment requires the unchanged existing canonical state and a current case revision.");
 await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" ("profileId",action,"actorId","actorRole",details,"createdAt") VALUES (${caseId},'verification_label_assigned_v1',${actor.id},${actor.role},${JSON.stringify({label,registryVersion:registry.version,reason:input.reason,previous: last?.details?.label||null})}::jsonb,clock_timestamp())`;
 return {saved:true};
}
