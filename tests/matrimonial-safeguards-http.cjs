// AEA-MAT-04 / Matrimonial 2.0 §5 §11 §22 §23. Real Express router + JWT, synthetic DB/SMTP doubles.
const assert=require("node:assert/strict");
const path=require("node:path");
const esbuild=require("esbuild");
const express=require("express");
const jwt=require("jsonwebtoken");
const id="00000000-0000-4000-8000-0000000000a1";
let record,audits,requests,sent;
const reset=()=>{
  record={id,authUserId:"cand-1",showOnPortal:true,privacyData:{shareGroup:true,shareInstitution:true},paymentStatus:"pending",feeAmount:15000,
    updatedAt:new Date("2026-12-22T00:00:00Z"),profileData:{references:[{name:"Ref One",phone:"03001111111",verificationStatus:"unverified"},{name:"Ref Two",phone:"03002222222",verificationStatus:"unverified"}]}};
  audits=[];requests=[{id:"r1",status:"accepted",photoAccessStatus:"released",contactAccessStatus:"released"}];sent=[];
};
const sqlOf=s=>s.join("?");
const db={
  admin:{findUnique:async({where})=>({"officer-1":{role:"matrimonial_manager"}})[where.id]||null},
  $queryRaw:async(strings,...args)=>{
    const sql=sqlOf(strings);
    if(sql.includes(`FROM "OfficeAccess"`))return []; // GOV-01: no limits and never switched off
    if(sql.includes('SELECT * FROM "Matrimonial" WHERE id=')||sql.includes('SELECT id,"profileData","updatedAt" FROM "Matrimonial" WHERE id='))return args[0]===id?[structuredClone(record)]:[];
    if(sql.includes("pg_advisory_xact_lock"))return [{locked:1}];
    if(sql.includes("safeguarding_concern"))return audits.filter(a=>["safeguarding_concern_v1","safeguarding_concern_status_v1"].includes(a.action)&&(!sql.includes("details->>'ref'=")||a.details.ref===args[0])).map(a=>({id:a.id,action:a.action,details:a.details,actorRole:a.role,createdAt:a.at}));
    throw new Error("Unexpected synthetic query: "+sql.slice(0,80));
  },
  $executeRaw:async(strings,...args)=>{
    const sql=sqlOf(strings);
    if(sql.includes(`FROM "OfficeAccess"`))return []; // GOV-01: no limits and never switched off
    if(sql.includes('INSERT INTO "MatrimonialAuditLog"')){
      // audit(): profileId, requestId, action, actorId, actorName, actorRole, ip, userAgent, details
      audits.push({id:"A"+audits.length,action:args[2],role:args[5],details:args[8]?JSON.parse(args[8]):{},at:new Date(Date.now()+audits.length)});return 1;
    }
    if(sql.includes('UPDATE "Matrimonial" SET "showOnPortal"=false')){record.showOnPortal=false;record.privacyData=JSON.parse(args[0]);record.updatedAt=new Date(record.updatedAt.getTime()+1000);return 1;}
    if(sql.includes('UPDATE "MatrimonialMatchRequest" SET "photoAccessStatus"=\'locked\'')){requests.forEach(r=>{r.photoAccessStatus="locked";r.contactAccessStatus="locked"});return requests.length;}
    if(sql.includes('UPDATE "Matrimonial" SET "profileData"=')){record.profileData=JSON.parse(args[0]);record.updatedAt=new Date(record.updatedAt.getTime()+1000);return 1;}
    throw new Error("Unexpected synthetic write: "+sql.slice(0,80));
  },
  $transaction:async fn=>{const r=structuredClone(record),a=structuredClone(audits);try{return await fn(db)}catch(e){record=r;audits=a;throw e;}},
};
global.__matDb=db;
global.__matMail={MASTER_EMAIL:"office@example.invalid",emailConfigured:()=>true,emailFrame:(_,b)=>b,sendEmail:async(...args)=>{sent.push(args);return {sent:true}}};
process.env.JWT_SECRET="synthetic-safeguards-only";
const token=(role,actor)=>jwt.sign({id:actor,role},process.env.JWT_SECRET,{expiresIn:300});
(async()=>{
  const bundle=path.join(process.cwd(),"tests","matrimonial-safeguards-test-bundle.cjs");
  let server;
  try{
    await esbuild.build({entryPoints:["backend/routes/matrimonial.ts"],outfile:bundle,bundle:true,platform:"node",packages:"external",logLevel:"silent",plugins:[{name:"doubles",setup(b){
      b.onResolve({filter:/\/(prisma|email)$/},a=>({path:a.path,namespace:"d"}));
      b.onLoad({filter:/.*/,namespace:"d"},a=>({contents:a.path.endsWith("prisma")?"export default globalThis.__matDb; export const prisma=globalThis.__matDb;":"export const {MASTER_EMAIL,emailConfigured,emailFrame,sendEmail}=globalThis.__matMail;"}));
    }}]});
    const app=express();app.use(express.json());app.use("/api/matrimonial",require(bundle).default);
    app.use((err,req,res,next)=>res.status(err.status||500).json({error:String(err.message||"failed")}));
    server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
    const base="http://127.0.0.1:"+server.address().port+"/api/matrimonial";
    const call=async(method,route,body,auth)=>{const r=await fetch(base+route,{method,headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json().catch(()=>null)};};
    let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
    const cand=token("applicant","cand-1"),other=token("applicant","cand-2"),staff=token("matrimonial_manager","officer-1");
    // §23 pause and withdraw: owner only, never checks payment (fee 15000 outstanding here).
    reset();
    eq((await call("POST","/mine/"+id+"/visibility",{action:"pause"})).status,401,"login required");
    eq((await call("POST","/mine/"+id+"/visibility",{action:"pause"},other)).status,404,"cannot pause someone else's profile");
    eq((await call("POST","/mine/"+id+"/visibility",{action:"delete"},cand)).status,400);
    let r=await call("POST","/mine/"+id+"/visibility",{action:"pause"},cand);
    eq([r.status,record.showOnPortal,record.privacyData.shareGroup,requests[0].photoAccessStatus],[200,false,true,"released"],"pause hides but keeps shares");
    eq(audits.at(-1).action,"candidate_profile_paused_v1");eq(audits.at(-1).details.paymentChecked,false,"payment never checked");
    reset();
    r=await call("POST","/mine/"+id+"/visibility",{action:"withdraw",reason:"No longer looking"},cand);
    eq([r.status,record.showOnPortal,record.privacyData.shareGroup,record.privacyData.shareInstitution,typeof record.privacyData.consentWithdrawnAt],[200,false,false,false,"string"]);
    eq([requests[0].photoAccessStatus,requests[0].contactAccessStatus],["locked","locked"],"released photo/contact locked on withdrawal");
    eq(audits.at(-1).action,"candidate_consent_withdrawn_v1");
    // §22 concerns: candidates report; office email has no details; staff review with a recorded note.
    reset();
    eq((await call("POST","/concerns",{category:"harassment",details:"short"},cand)).status,400);
    eq((await call("POST","/concerns",{category:"harassment",details:"Repeated unwanted messages from a family."})).status,401);
    r=await call("POST","/concerns",{category:"harassment",aboutProfileCode:"aaf-mat-1a2b3c4d",details:"Repeated unwanted messages from a family after I declined."},cand);
    eq(r.status,201);const ref=r.data.ref;assert.match(ref,/^AAF-CON-[0-9A-F]{8}$/);n++;
    eq(sent.length,1);eq(sent[0][0],"office@example.invalid");eq(JSON.stringify(sent[0]).includes("unwanted messages"),false,"email preview contains no details");
    eq((await call("GET","/concerns",undefined,cand)).status,403,"candidates cannot list concerns");
    r=await call("GET","/concerns",undefined,staff);
    eq([r.status,r.data.concerns.length,r.data.concerns[0].ref,r.data.concerns[0].state,r.data.concerns[0].aboutProfileCode],[200,1,ref,"received","AAF-MAT-1A2B3C4D"]);
    eq((await call("PATCH","/concerns/"+ref,{state:"under_review"},staff)).status,400,"note required");
    eq((await call("PATCH","/concerns/"+ref,{state:"under_review",note:"Contacted the reporter"},staff)).status,200);
    eq((await call("PATCH","/concerns/"+ref,{state:"resolved",note:"Profile suspended after review"},staff)).status,200);
    eq((await call("PATCH","/concerns/"+ref,{state:"under_review",note:"Reopen attempt"},staff)).status,409,"closed concern cannot be silently reopened");
    eq((await call("PATCH","/concerns/AAF-CON-00000000",{state:"resolved",note:"Missing case"},staff)).status,404);
    r=await call("GET","/concerns",undefined,staff);eq([r.data.concerns[0].state,r.data.concerns[0].history.length],["resolved",2]);
    // §11 reference checks: staff only, consent confirmation and current revision required, history kept.
    reset();
    const body=(o={})=>({outcome:"verified",note:"Spoke to reference; confirmed acquaintance of 10 years",consentConfirmed:true,expectedUpdatedAt:record.updatedAt.toISOString(),...o});
    eq((await call("POST","/"+id+"/references/0/check",body(),cand)).status,403,"candidates cannot mark references");
    eq((await call("POST","/"+id+"/references/0/check",body({consentConfirmed:false}),staff)).status,400,"consent confirmation required");
    eq((await call("POST","/"+id+"/references/0/check",body({outcome:"excellent person"}),staff)).status,400,"no subjective ratings");
    eq((await call("POST","/"+id+"/references/0/check",body({expectedUpdatedAt:"2020-01-01T00:00:00.000Z"}),staff)).status,409,"stale revision refused");
    eq((await call("POST","/"+id+"/references/5/check",body(),staff)).status,409,"missing reference");
    eq((await call("POST","/"+id+"/references/0/check",body(),staff)).status,200);
    eq((await call("POST","/"+id+"/references/1/check",body({outcome:"discrepancy_identified",note:"Phone number belongs to a different person"}),staff)).status,200);
    eq([record.profileData.references[0].verificationStatus,record.profileData.references[1].verificationStatus,record.profileData.references[0].verificationHistory.length],["verified","discrepancy_identified",1]);
    eq(audits.filter(a=>a.action==="reference_check_recorded_v1").length,2);
    console.log("PASS: "+n+" safeguard HTTP assertions (real router/JWT; synthetic DB/SMTP)");
  }finally{server?.close();require("node:fs").rmSync(bundle,{force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
