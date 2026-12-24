// GOV-03/04/09/11 MAT-APP-02: actual Express HTTP/JWT routes, synthetic DB/SMTP doubles.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const esbuild=require("esbuild");
const express=require("express");
const jwt=require("jsonwebtoken");
const id="00000000-0000-4000-8000-000000000001";
const start=Date.parse("2026-12-14T00:00:00Z");
let record, audits=[], sent=[], failAudit=false, feeAckPending=false, sequence=0;
let mandatoryFee=false,evidence=[];
const copy=value=>structuredClone(value);
const reset=(patch={})=>{
  record={id,feeAmount:15000,name:"Synthetic adult",gender:"female",age:"30",city:"Fixture city",education:"Fixture degree",profession:"Fixture profession",photoUrl:"/api/matrimonial/private-file/00000000-0000-4000-8000-0000000000f1",contact:"03000000000",authUserId:"candidate-fixture",candidateConsent:true,candidateConsentAt:new Date(start),relationToCandidate:"Self",applicationSource:"self_service",isActive:true,status:"pending",paymentStatus:"verified",verificationStatus:"identity_checked",showOnPortal:false,adminNote:"Previous review",updatedAt:new Date(start),createdAt:new Date(start),profileData:{cnicFrontUrl:"x",cnicBackUrl:"y",references:[{name:"A",phone:"03000000001"},{name:"B",phone:"03000000002"}]},preferenceData:{},privacyData:{},...patch};
  audits=[];sent=[];failAudit=false;feeAckPending=false;sequence=0;
};
reset();
const db={
  admin:{findUnique:async({where})=>where.id==="admin-fixture"?{role:"admin"}:where.id==="officer-fixture"?{role:"matrimonial_manager"}:null},
  authUser:{findUnique:async({where})=>({email:where.id+"@example.invalid",verifiedAt:new Date(start)})},
  formDraft:{findUnique:async()=>({status:"incomplete",updatedAt:new Date(start),data:{relationToCandidate:"Daughter",name:"Synthetic",age:"26",contact:"SECRET",candidateConsent:true,photoUrl:"PRIVATE",paymentProofUrl:"PRIVATE",shareGroup:true}})},
  matrimonial:{update:async({where,data})=>{
    assert.equal(where.id,id);
    for(const [k,v] of Object.entries(data))if(v!==undefined)record[k]=v;
    record.updatedAt=new Date(start+(++sequence)*1000);
    return copy(record);
  }},
  $queryRaw:async(strings,...args)=>{
    const sql=strings.join("?");
    if(sql.includes('FROM "OfficeAccess"'))return []; // GOV-01: no limits and never switched off
    if(sql.includes('SELECT * FROM "Matrimonial" WHERE "id"='))return args[0]===id?[copy(record)]:[];
    if(sql.includes('FROM "MatrimonialOfficeEvidence"'))return evidence.map(kind=>({kind}));
    if(sql.includes('SELECT "feeAmount" FROM "Matrimonial"'))return [{feeAmount:record.feeAmount}];
    if(sql.includes("finance_secretary"))return [{email:"finance@example.invalid"}];
    if(sql.includes("action='notice_retry'"))return audits.filter(a=>a[2]==="notice_retry");
    if(sql.includes('SELECT id,details,"createdAt"')&&sql.includes("action=?")){
      const row=audits.filter(a=>a[2]===args[1]).at(-1);
      return row?[{id:"sent",details:JSON.parse(row.at(-1)),createdAt:new Date()}]:[{id:"old",details:{recipient:"finance",sent:false},createdAt:new Date()}];
    }
    if(sql.includes("lawyer_directory_v1"))return [{id:"V1",details:{entry:{id:"test-lawyer",status:"verified",reviewBy:new Date(Date.now()+86400000).toISOString().slice(0,10)}}}];
    if(sql.includes("family_offer")||sql.includes("family_accepted")){
      return audits.filter(a=>(sql.includes("family_offer")?a[2]==="family_offer":["family_accepted","family_revoked"].includes(a[2]))&&JSON.parse(a.at(-1)).key===args[0]).map(a=>({actorId:a[3],details:JSON.parse(a.at(-1))}));
    }
    // AEA-MAT-03: the approval checklist reads the approved fee schedule (synthetic: compulsory fee switch).
    if(sql.includes("to_regclass('public.\"MatrimonialAuditLog\"')"))return [{available:true}];
    if(sql.includes("action='fee_policy_approved_v1'"))return mandatoryFee?[{id:"FEE1",actorId:"f",details:{member:5000,nonMember:15000,mandatoryAdvance:true,advanceStage:"office_processing",freeUntil:null}}]:[];
    if(sql.includes("service_fee_adjusted"))return feeAckPending?[{pending:1}]:[];
    if(sql.includes("sum(f.amount)"))return [{paid:0,invalid:0}];
    throw new Error("Unexpected synthetic query");
  },
  $executeRaw:async(strings,...args)=>{
    const sql=strings.join("?");
    if(sql.includes('INSERT INTO "MatrimonialAuditLog"')){
      if(failAudit)throw new Error("Synthetic audit failure");
      audits.push(args);return 1;
    }
    if(sql.includes('SET "verificationStatus"=')){record.verificationStatus=args[0];record.updatedAt=new Date(start+(++sequence)*1000);return 1;}
    throw new Error("Unexpected synthetic write");
  },
  $transaction:async fn=>{
    const previous=copy(record),log=copy(audits);
    try{return await fn(db)}catch(e){record=previous;audits=log;throw e;}
  }
};
global.__matDb=db;
global.__matMail={MASTER_EMAIL:"office@example.invalid",emailConfigured:()=>true,emailFrame:(_,body)=>body,sendEmail:async(...args)=>{sent.push(args);return {sent:true}}};
delete process.env.FINANCE_SECRETARY_EMAIL;
process.env.JWT_SECRET="synthetic-admin-http-regression-only";
const token=(role="matrimonial_manager",actor="officer-fixture",expiresIn=300)=>jwt.sign({id:actor,role},process.env.JWT_SECRET,{expiresIn});
(async()=>{
  const bundle=path.join(process.cwd(),"tests","matrimonial-admin-http-test-bundle.cjs");
  let server;
  try{
    await esbuild.build({entryPoints:["backend/routes/matrimonial.ts"],outfile:bundle,bundle:true,platform:"node",packages:"external",plugins:[{
      name:"isolated-matrimonial-services",setup(build){
        build.onResolve({filter:/\/(prisma|email)$/},args=>({path:args.path,namespace:"mat-double"}));
        build.onLoad({filter:/.*/,namespace:"mat-double"},args=>({contents:args.path.endsWith("prisma")?"export default globalThis.__matDb; export const prisma=globalThis.__matDb;":"export const {MASTER_EMAIL,emailConfigured,emailFrame,sendEmail}=globalThis.__matMail;"}));
      }
    }]});
    const app=express();app.use(express.json());app.use("/api/matrimonial",require(bundle).default);
    app.use((err,req,res,next)=>res.status(err.status||500).json({error:"Synthetic request failed"}));
    server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
    const base="http://127.0.0.1:"+server.address().port+"/api/matrimonial";
    let passed=0;
    const eq=(a,b)=>{assert.deepEqual(a,b);passed++};
    const request=async(method,route,body,auth=token())=>{
      const headers={"Content-Type":"application/json"};
      if(auth)headers.Authorization="Bearer "+auth;
      const response=await fetch(base+route,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:response.status,data:response.headers.get("content-type")?.includes("json")?await response.json():await response.text(),cache:response.headers.get("cache-control")};
    };
    const decide=(body={},auth=token())=>request("PATCH","/"+id+"/status",{status:"approved",expectedUpdatedAt:record.updatedAt.toISOString(),adminNote:"Synthetic official review completed",...body},auth);
    reset({profileData:{declaration:{timing:"now"}}});
    const retry={version:"old",kind:"application_notification"};
    const adminToken=token("admin","admin-fixture");
    eq((await request("POST","/"+id+"/notices",retry)).status,403);
    eq((await request("POST","/"+id+"/notices",retry,adminToken)).data.sent,true);
    eq(sent[0][0],"finance@example.invalid");
    eq((await request("POST","/"+id+"/notices",retry,adminToken)).status,409);
    eq(sent.length,1);
    reset();
    const family=(who,body)=>request("POST","/family-draft",body,token("applicant",who));
    const propose={action:"offer",email:"candidate@example.invalid",authorized:true};
    const issued=await family("relative",propose);
    eq(issued.status,200);
    const use={action:"accept",code:issued.data.code};
    eq((await family("other",use)).status,409);
    const accepted=await family("candidate",use);
    eq(accepted.status,200);
    eq(accepted.data.fields,{name:"Synthetic",age:"26"});
    eq((await family("candidate",use)).status,409);
    const again=await family("relative",propose);
    eq((await family("relative",{action:"revoke",code:again.data.code})).status,200);
    eq((await family("candidate",{...use,code:again.data.code})).status,409);
    eq((await family("relative",{...propose,authorized:false})).status,400);
    reset({profileData:{legalAssistanceRequested:true}});
    const refer=(who,body)=>request("POST","/referral-choice",body,token("applicant",who));
    const law={action:"allow",id,entry:"test-lawyer",version:"V1",contactOnly:true,separateFees:true};
    eq((await refer("other",law)).status,404);
    eq((await refer("candidate-fixture",{...law,separateFees:false})).status,400);
    eq((await refer("candidate-fixture",{...law,version:"expired"})).status,409);
    eq((await refer("candidate-fixture",law)).status,200);
    eq((await refer("candidate-fixture",{action:"revoke",id})).status,200);
    eq(sent.length,0);
    reset();
    eq((await request("GET","?id="+id,undefined,"")).status,401);
    eq((await request("GET","?id="+id,undefined,token("member","fixture-member"))).status,403);
    eq((await request("GET","?id="+id,undefined,token("matrimonial_manager","revoked"))).status,403);
    const loaded=await request("GET","?id="+id);eq(loaded.status,200);eq(loaded.data.profiles[0].approvalBlockers,[]);eq(loaded.cache,"private, no-store");
    // AEA-MAT-03: compulsory fee switch ON — an unverified paid case is blocked even for admins; verified is not.
    mandatoryFee=true;reset({paymentStatus:"pending"});
    const gated=await request("GET","?id="+id);eq(gated.data.profiles[0].approvalBlockers.some(x=>/Finance must verify/.test(x)),true);
    reset({paymentStatus:"verified"});eq((await request("GET","?id="+id)).data.profiles[0].approvalBlockers.some(x=>/Finance must verify/.test(x)),false);
    reset({paymentStatus:"pending",feeAmount:0});eq((await request("GET","?id="+id)).data.profiles[0].approvalBlockers.some(x=>/Finance must verify/.test(x)),false);
    mandatoryFee=false;reset();
    eq((await request("GET","?id=missing")).status,404);
    eq((await decide({},token("finance_secretary"))).status,403);
    eq((await decide({},token("matrimonial_manager","officer-fixture",-1))).status,401);
    eq((await decide({expectedUpdatedAt:"2000-01-01T00:00:00Z"})).status,409);
    eq((await decide({expectedUpdatedAt:undefined})).status,409);
    eq((await decide({adminNote:""})).status,409);
    eq((await decide({paymentStatus:"received"})).status,409);
    reset({candidateConsent:false});eq((await decide()).status,409);
    reset({applicationSource:"admin_manual"});eq((await decide()).status,409);
    reset({verificationStatus:"pending"});eq((await decide()).status,409);
    // The photo and the CNIC are asked for at approval; a CNIC scan in the office file counts too.
    reset({photoUrl:null});eq((await decide()).status,409);
    reset({profileData:{}});eq((await decide()).status,409);
    reset({profileData:{cnicFrontUrl:"x",cnicBackUrl:"y"}});eq((await decide()).status,409,"references are needed");
    evidence=["cnic-front","cnic-back"];reset({profileData:{references:[{name:"A",phone:"03000000001"},{name:"B",phone:"03000000002"}]}});eq((await decide()).status,200);evidence=[];
    // An office file can be approved once the officer recorded who told the office that the candidate agrees.
    const cnic={cnicFrontUrl:"x",cnicBackUrl:"y",references:[{name:"A",phone:"03000000001"},{name:"B",phone:"03000000002"}]};
    reset({applicationSource:"admin_manual",authUserId:null,profileData:{...cnic,officeConsent:{agreed:true,by:"officer-fixture",at:"2026-12-24T00:00:00Z"}}});eq((await decide()).status,200);
    reset({paymentStatus:"pending"});eq((await decide()).status,409);
    eq((await request("GET","?id="+id)).data.profiles[0].approvalBlockers,["Admin review required for an outstanding fee."]);
    eq((await request("GET","?id="+id,undefined,adminToken)).data.profiles[0].approvalBlockers,[]);
    feeAckPending=true;
    eq((await request("GET","?id="+id,undefined,adminToken)).data.profiles[0].approvalBlockers,["Candidate must acknowledge the revised fee before approval."]);
    eq((await decide({},adminToken)).status,409);
    feeAckPending=false;
    eq((await decide({},token("admin","admin-fixture"))).status,200);
    eq(record.paymentStatus,"pending");eq(record.status,"approved");eq(record.showOnPortal,false);
    reset({isActive:false});eq((await decide()).status,409);
    reset({age:"17"});eq((await decide()).status,409);
    reset();eq((await request("PUT","/"+id,{status:"approved",expectedUpdatedAt:record.updatedAt.toISOString()})).status,409);
    const saved=await request("PUT","/"+id,{adminNote:"Changed internal note",expectedUpdatedAt:record.updatedAt.toISOString()});
    eq(saved.status,200);eq(record.status,"pending");eq(record.paymentStatus,"verified");eq(record.candidateConsent,true);eq(record.applicationSource,"self_service");
    reset({showOnPortal:true});failAudit=true;eq((await decide()).status,500);eq(record.status,"pending");eq(sent.length,0);eq(audits.length,0);
    failAudit=false;const approved=await decide();eq(approved.status,200);eq(approved.data.status,"approved");eq(record.showOnPortal,true,"an open profile stays open when it is verified");eq(audits.length,2);eq(sent.length,1);
    const replay=await decide();eq(replay.status,200);eq(audits.length,2);eq(sent.length,1);
    eq((await request("GET","?id="+id)).data.profiles[0].status,"approved");
    console.log("PASS: "+passed+" matrimonial administrative HTTP assertions (real router/JWT; mock DB/SMTP; not production acceptance).");
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    if(fs.existsSync(bundle))fs.unlinkSync(bundle);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
