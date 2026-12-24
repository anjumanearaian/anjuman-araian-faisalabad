import {Prisma} from "@prisma/client";
import {advanceFeeStage,AdvanceFeeStage} from "./advanceFeeControl";
import {MATRIMONIAL_DEFAULT_FEE,validMatrimonialRates,canApproveMatrimonialRate,singleSuperAdminMode,canSingleOfficerReview,validFreeUntil,freeRunning,freeScopeOf,FreeScope} from "./matrimonialBaselinePolicy";
import {writeFinanceAudit} from "./feeAudit";
// GOV-04/05/09. Reuse the append-only audit table; general site-settings edits cannot change this policy.
type Rate={version:string;member:number;nonMember:number;mandatoryAdvance:boolean;advanceStage:AdvanceFeeStage;freeUntil:string|null;freeFrom:string|null;freeOpen:boolean;freeScope:FreeScope;freeNow:boolean};
type Row={id:string;actorId:string|null;actorName?:string|null;actorRole?:string|null;createdAt?:Date;details:any};
type Officer={id:string|null;name:string;role:string};
type Terms=Omit<Rate,"version"|"freeNow">;
const baseline:Rate={version:"baseline-v1",member:MATRIMONIAL_DEFAULT_FEE.member,nonMember:MATRIMONIAL_DEFAULT_FEE.non_member,mandatoryAdvance:false,advanceStage:"office_processing",freeUntil:null,freeFrom:null,freeOpen:false,freeScope:"all",freeNow:false};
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
  const d=row.details;
  if(!validMatrimonialRates(d?.member,d?.nonMember))throw conflict("Approved fee policy is invalid; finance review required.");
  if(d.mandatoryAdvance!==undefined&&typeof d.mandatoryAdvance!=="boolean")throw conflict("Invalid approved advance fee policy.");
  const freeUntil=storedFreeUntil(d.freeUntil),freeFrom=storedFreeUntil(d.freeFrom);
  if(freeUntil===undefined||freeFrom===undefined)throw conflict("Approved free period is invalid; finance review required.");
  const plan={freeUntil,freeFrom,freeOpen:d.freeOpen===true};
  return {version:row.id,member:d.member,nonMember:d.nonMember,mandatoryAdvance:d.mandatoryAdvance===true,advanceStage:advanceFeeStage(d.advanceStage),...plan,freeScope:freeScopeOf(d.freeScope),freeNow:freeRunning(plan)};
}
export async function feePolicyState(tx:Prisma.TransactionClient,who?:Officer){
  const enabled=await available(tx),active=await readMatrimonialRates(tx);
  if(!enabled)return {available:false,active,pending:null};
  // The newest proposal waits for a decision until it is approved, returned or withdrawn.
  const [row]=await tx.$queryRaw<Row[]>`SELECT p.id,p."actorId",p."actorName",p."actorRole",p."createdAt",p.details FROM "MatrimonialAuditLog" p WHERE p.action='fee_policy_proposed_v1'
    AND NOT EXISTS(SELECT 1 FROM "MatrimonialAuditLog" x WHERE x.action IN ('fee_policy_withdrawn_v1','fee_policy_rejected_v1','fee_policy_superseded_v1') AND x.details->>'proposalId'=p.id)
    AND p.id=(SELECT id FROM "MatrimonialAuditLog" WHERE action='fee_policy_proposed_v1' ORDER BY "createdAt" DESC,id DESC LIMIT 1)`;
  const d=row?.details;
  const singleOfficer=Boolean(singleSuperAdminMode()&&who?.id&&who.role==="super_admin"&&who.id===row?.actorId);
  const pending=row&&d?.baseVersion===active.version&&validMatrimonialRates(d?.member,d?.nonMember)?{id:row.id,member:d.member,nonMember:d.nonMember,mandatoryAdvance:typeof d.mandatoryAdvance==="boolean"?d.mandatoryAdvance:active.mandatoryAdvance,advanceStage:d.advanceStage===undefined?active.advanceStage:advanceFeeStage(d.advanceStage),freeUntil:storedFreeUntil(d.freeUntil)??null,freeFrom:storedFreeUntil(d.freeFrom)??null,freeOpen:d.freeOpen===true,freeScope:d.freeScope===undefined?active.freeScope:freeScopeOf(d.freeScope),reason:String(d.reason||""),baseVersion:d.baseVersion,
    submittedBy:row.actorName||"Officer",submittedRole:row.actorRole||"",submittedAt:row.createdAt??null,assignedTo:typeof d.assignedTo==="string"?d.assignedTo:null,own:Boolean(who?.id&&who.id===row.actorId),
    canApprove:singleOfficer||canApproveMatrimonialRate(who?.id||"",who?.role||"",row.actorId||"",d.baseVersion,active.version),requiresSingleOfficerReason:singleOfficer,approvalBlocker:singleOfficer?null:!who?.id||!["super_admin","finance_secretary"].includes(who.role)?"Requires Finance Secretary or Super Admin.":who.id===row.actorId?"You submitted this proposal. A different authorized officer must approve.":null}:null;
  return {available:true,active,pending,singleSuperAdminMode:singleSuperAdminMode()&&who?.role==="super_admin"};
}
type FeeInput=
  |{action:"matrimonial_fee_propose";member:number;nonMember:number;reason:string;baseVersion:string;mandatoryAdvance?:boolean;advanceStage?:AdvanceFeeStage;freeUntil?:string|null;freeFrom?:string|null;freeOpen?:boolean;freeScope?:FreeScope;assignedTo?:string|null;applyNow?:boolean}
  |{action:"matrimonial_fee_approve";proposalId:string;baseVersion:string;singleOfficerReason?:string}
  |{action:"matrimonial_fee_withdraw";proposalId:string;baseVersion:string;reason:string}
  |{action:"matrimonial_fee_reject";proposalId:string;baseVersion:string;reason:string};
const terms=(r:Terms)=>({member:r.member,nonMember:r.nonMember,freeFrom:r.freeFrom,freeUntil:r.freeUntil,freeOpen:r.freeOpen,freeScope:r.freeScope,mandatoryAdvance:r.mandatoryAdvance,advanceStage:r.advanceStage});
export async function writeFeePolicy(tx:Prisma.TransactionClient,who:Officer,input:FeeInput){
  if(!who.id||!(await available(tx)))throw conflict("The fee policy audit store is unavailable.");
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(7261,1401)`;
  const state=await feePolicyState(tx,who);
  if(state.active.version!==input.baseVersion)throw conflict("Fee policy changed. Refresh before acting.");
  const log=(action:string,details:unknown)=>tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorName","actorRole",details,"createdAt") VALUES (${action},${who.id},${who.name},${who.role},${JSON.stringify(details)}::jsonb,clock_timestamp())`;
  const audit=(action:string,after:unknown)=>writeFinanceAudit(tx,who,action,terms(state.active),after);
  // Older proposals stay in the history, marked as replaced, so none of them can be approved by mistake.
  const replaceOlder=async(keep:string|null,why:string)=>{
    const count=await tx.$executeRaw`INSERT INTO "MatrimonialAuditLog" (action,"actorId","actorName","actorRole",details,"createdAt")
      SELECT 'fee_policy_superseded_v1',${who.id},${who.name},${who.role},jsonb_build_object('proposalId',p.id,'reason',${why}::text),clock_timestamp() FROM "MatrimonialAuditLog" p
      WHERE p.action='fee_policy_proposed_v1' AND p.id IS DISTINCT FROM ${keep} AND NOT EXISTS(SELECT 1 FROM "MatrimonialAuditLog" x WHERE x.action LIKE 'fee_policy_%' AND x.details->>'proposalId'=p.id)`;
    if(count)await audit("matrimonial_fee_superseded",{...terms(state.active),reason:`${count} older ${count===1?"proposal":"proposals"} closed. ${why}`});
  };
  if(input.action==="matrimonial_fee_propose"){
    if(!validMatrimonialRates(input.member,input.nonMember)||input.reason.trim().length<5)throw conflict("Enter whole-rupee rates (0 = free) and an official reason.");
    const freeOpen=input.freeOpen===true,freeUntil=freeOpen?null:input.freeUntil??null,freeFrom=freeOpen||freeUntil?input.freeFrom??null:null;
    if(freeUntil!=null&&!validFreeUntil(freeUntil))throw conflict("Free period end date must be today or later (Pakistan time), within three years.");
    // The start date of a period that is already running stays as it was approved.
    if(freeFrom!=null&&freeFrom!==state.active.freeFrom&&!validFreeUntil(freeFrom))throw conflict("Free period start date must be today or later (Pakistan time).");
    if(freeFrom&&freeUntil&&freeFrom>freeUntil)throw conflict("The free period must end on or after its start date.");
    const details={...terms({member:input.member,nonMember:input.nonMember,freeUntil,freeFrom,freeOpen,freeScope:input.freeScope===undefined?state.active.freeScope:freeScopeOf(input.freeScope),mandatoryAdvance:input.mandatoryAdvance??state.active.mandatoryAdvance,advanceStage:input.advanceStage===undefined?state.active.advanceStage:advanceFeeStage(input.advanceStage)}),reason:input.reason.trim(),baseVersion:input.baseVersion,assignedTo:input.assignedTo??null};
    if(state.pending&&!input.applyNow&&JSON.stringify(terms(details))===JSON.stringify(terms(state.pending)))throw conflict("This same change is already waiting for approval.");
    await log("fee_policy_proposed_v1",details);
    await audit("matrimonial_fee_proposed",{...terms(details),reason:details.reason});
    await replaceOlder((await feePolicyState(tx,who)).pending?.id||null,"Replaced by a newer proposal.");
  }else{
    if(!state.pending||state.pending.id!==input.proposalId)throw conflict("Proposal changed or has already been reviewed.");
    const p=state.pending,rows=await tx.$queryRaw<Row[]>`SELECT id,"actorId",details FROM "MatrimonialAuditLog" WHERE id=${input.proposalId} AND action='fee_policy_proposed_v1'`,proposal=rows[0];
    if(input.action==="matrimonial_fee_withdraw"){
      if(!proposal||(proposal.actorId!==who.id&&who.role!=="super_admin"))throw Object.assign(new Error("Only the officer who submitted this proposal, or a Super Admin, can withdraw it."),{status:403});
      await log("fee_policy_withdrawn_v1",{proposalId:proposal.id,reason:input.reason.trim()});
      await audit("matrimonial_fee_withdrawn",{...terms(state.active),reason:input.reason.trim()});
      return feePolicyState(tx,who);
    }
    if(input.action==="matrimonial_fee_reject"){
      if(!proposal||!canApproveMatrimonialRate(who.id,who.role,proposal.actorId||"",proposal.details?.baseVersion,state.active.version))throw Object.assign(new Error("A different authorized finance secretary or Super Admin must review the current proposal."),{status:403});
      await log("fee_policy_rejected_v1",{proposalId:proposal.id,reason:input.reason.trim()});
      await audit("matrimonial_fee_rejected",{...terms(state.active),reason:input.reason.trim()});
      return feePolicyState(tx,who);
    }
    const single=Boolean(proposal&&canSingleOfficerReview(who.id,who.role,proposal.actorId,input.singleOfficerReason)&&proposal.details?.baseVersion===state.active.version);
    if(!proposal||(!single&&!canApproveMatrimonialRate(who.id,who.role,proposal.actorId||"",proposal.details?.baseVersion,state.active.version)))throw Object.assign(new Error("A different authorized finance secretary or Super Admin must approve the current proposal."),{status:403});
    if(p.freeUntil&&!validFreeUntil(p.freeUntil))throw conflict("The proposed free period has already ended. Submit a new proposal.");
    const details={...terms(p),proposalId:proposal.id,baseVersion:state.active.version,...(single?{reviewMode:"single_super_admin",singleOfficerReason:input.singleOfficerReason!.trim()}:{reviewMode:"independent"})};
    await log("fee_policy_approved_v1",details);
    await audit("matrimonial_fee_approved",{...terms(p),reason:p.reason});
  }
  return feePolicyState(tx,who);
}
