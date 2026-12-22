import {Prisma} from "@prisma/client";
import {advanceFeeStage,AdvanceFeeStage} from "./advanceFeeControl";
import {MATRIMONIAL_DEFAULT_FEE,validMatrimonialRates,canApproveMatrimonialRate,singleSuperAdminMode,canSingleOfficerReview,validFreeUntil,freePeriodActive,freeScopeOf,FreeScope} from "./matrimonialBaselinePolicy";
// GOV-04/05/09. Reuse the append-only audit table; general site-settings edits cannot change this policy.
type Rate={version:string;member:number;nonMember:number;mandatoryAdvance:boolean;advanceStage:AdvanceFeeStage;freeUntil:string|null;freeScope:FreeScope;freeNow:boolean};
type Row={id:string;actorId:string|null;details:any};
type Officer={id:string|null;name:string;role:string};
const baseline:Rate={version:"baseline-v1",member:MATRIMONIAL_DEFAULT_FEE.member,nonMember:MATRIMONIAL_DEFAULT_FEE.non_member,mandatoryAdvance:false,advanceStage:"office_processing",freeUntil:null,freeScope:"all",freeNow:false};
// A stored free date is shape-checked only; it may be in the past once the period has ended.
const storedFreeUntil=(v:unknown)=>v===undefined||v===null?null:typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:undefined;
const conflict=(message:string)=>Object.assign(new Error(message),{status:409});
async function available(tx:Prisma.TransactionClient){
  const [row]=await tx.$queryRaw<{available:boolean}[]>`SELECT to_regclass('public."MatrimonialAuditLog"') IS NOT NULL AS available`;
  return row?.available===true;
}
export async function readMatrimonialRates(tx:Prisma.TransactionClient):Promise<Rate>{
  if(!(await available(tx)))return {...baseline};
  const [row]=await tx.$queryRaw<Row[]>`SELECT id,"actorId",details FROM "MatrimonialAuditLog" WHERE action='fee_policy_approved_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  if(!row)return {...baseline};
  if(!validMatrimonialRates(row.details?.member,row.details?.nonMember))throw conflict("Approved fee policy is invalid; finance review required.");
  if(row.details.mandatoryAdvance!==undefined&&typeof row.details.mandatoryAdvance!=="boolean")throw conflict("Invalid approved advance fee policy.");
  const freeUntil=storedFreeUntil(row.details.freeUntil);
  if(freeUntil===undefined)throw conflict("Approved free period is invalid; finance review required.");
  return {version:row.id,member:row.details.member,nonMember:row.details.nonMember,mandatoryAdvance:row.details.mandatoryAdvance===true,advanceStage:advanceFeeStage(row.details.advanceStage),freeUntil,freeScope:freeScopeOf(row.details.freeScope),freeNow:freePeriodActive(freeUntil)};
}
export async function feePolicyState(tx:Prisma.TransactionClient,who?:Officer){
  const enabled=await available(tx),active=await readMatrimonialRates(tx);
  if(!enabled)return {available:false,active,pending:null};
  const [row]=await tx.$queryRaw<Row[]>`SELECT id,"actorId",details FROM "MatrimonialAuditLog" WHERE action='fee_policy_proposed_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1`;
  const d=row?.details;
  const singleOfficer=Boolean(singleSuperAdminMode()&&who?.id&&who.role==="super_admin"&&who.id===row?.actorId);
  const pending=row&&d?.baseVersion===active.version&&validMatrimonialRates(d?.member,d?.nonMember)?{id:row.id,member:d.member,nonMember:d.nonMember,mandatoryAdvance:typeof d.mandatoryAdvance==="boolean"?d.mandatoryAdvance:active.mandatoryAdvance,advanceStage:d.advanceStage===undefined?active.advanceStage:advanceFeeStage(d.advanceStage),freeUntil:storedFreeUntil(d.freeUntil)??null,freeScope:d.freeScope===undefined?active.freeScope:freeScopeOf(d.freeScope),reason:String(d.reason||""),baseVersion:d.baseVersion,canApprove:singleOfficer||canApproveMatrimonialRate(who?.id||"",who?.role||"",row.actorId||"",d.baseVersion,active.version),requiresSingleOfficerReason:singleOfficer,approvalBlocker:singleOfficer?null:!who?.id||!["super_admin","finance_secretary"].includes(who.role)?"Requires Finance Secretary or Super Admin.":who.id===row.actorId?"You submitted this proposal. A different authorized officer must approve.":null}:null;
  return {available:true,active,pending,singleSuperAdminMode:singleSuperAdminMode()&&who?.role==="super_admin"};
}
export async function writeFeePolicy(tx:Prisma.TransactionClient,who:Officer,input:{action:"matrimonial_fee_propose";member:number;nonMember:number;reason:string;baseVersion:string;mandatoryAdvance?:boolean;advanceStage?:AdvanceFeeStage;freeUntil?:string|null;freeScope?:FreeScope}|{action:"matrimonial_fee_approve";proposalId:string;baseVersion:string;singleOfficerReason?:string}){
  if(!who.id||!(await available(tx)))throw conflict("The fee policy audit store is unavailable.");
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1401)`;
  const state=await feePolicyState(tx);
  if(state.active.version!==input.baseVersion)throw conflict("Fee policy changed. Refresh before acting.");
  if(input.action==="matrimonial_fee_propose"){
    if(!validMatrimonialRates(input.member,input.nonMember)||input.reason.trim().length<5)throw conflict("Enter whole-rupee rates (0 = free) and an official reason.");
    if(input.freeUntil!=null&&!validFreeUntil(input.freeUntil))throw conflict("Free period end date must be today or later (Pakistan time), within three years.");
    const details={member:input.member,nonMember:input.nonMember,freeUntil:input.freeUntil??null,freeScope:input.freeScope===undefined?state.active.freeScope:freeScopeOf(input.freeScope),mandatoryAdvance:input.mandatoryAdvance??state.active.mandatoryAdvance,advanceStage:input.advanceStage===undefined?state.active.advanceStage:advanceFeeStage(input.advanceStage),reason:input.reason.trim(),baseVersion:input.baseVersion};
    await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorName","actorRole",details,"createdAt") VALUES ('fee_policy_proposed_v1',${who.id},${who.name},${who.role},${JSON.stringify(details)}::jsonb,clock_timestamp())`;
  }else{
    if(!state.pending||state.pending.id!==input.proposalId)throw conflict("Proposal changed or has already been reviewed.");
    const [proposal]=await tx.$queryRaw<Row[]>`SELECT id,"actorId",details FROM "MatrimonialAuditLog" WHERE id=${input.proposalId} AND action='fee_policy_proposed_v1'`;
    const single=Boolean(proposal&&canSingleOfficerReview(who.id,who.role,proposal.actorId,input.singleOfficerReason)&&proposal.details?.baseVersion===state.active.version);
    if(!proposal||(!single&&!canApproveMatrimonialRate(who.id,who.role,proposal.actorId||"",proposal.details?.baseVersion,state.active.version)))throw Object.assign(new Error("A different authorized finance secretary or Super Admin must approve the current proposal."),{status:403});
    if(state.pending.freeUntil&&!validFreeUntil(state.pending.freeUntil))throw conflict("The proposed free period has already ended. Submit a new proposal.");
    const details={member:state.pending.member,nonMember:state.pending.nonMember,freeUntil:state.pending.freeUntil,freeScope:state.pending.freeScope,mandatoryAdvance:state.pending.mandatoryAdvance,advanceStage:state.pending.advanceStage,proposalId:proposal.id,baseVersion:state.active.version,...(single?{reviewMode:"single_super_admin",singleOfficerReason:input.singleOfficerReason!.trim()}:{reviewMode:"independent"})};
    await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorName","actorRole",details,"createdAt") VALUES ('fee_policy_approved_v1',${who.id},${who.name},${who.role},${JSON.stringify(details)}::jsonb,clock_timestamp())`;
  }
  return feePolicyState(tx,who);
}
