// GOV-03/04/05/09/11/14/15. Real authenticated API, database guard,
// actual React correction component in disposable Chromium. Never production.
const assert=require("node:assert/strict"), fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const {spawn}=require("node:child_process");
const url=new URL(process.env.AEA_RECEIPT_FIXTURE_URL||"");
assert.equal(url.protocol,"postgresql:");
assert.ok(["localhost","127.0.0.1"].includes(url.hostname));
assert.equal(url.port,"5432");
assert.equal(url.pathname,"/membership_receipt_fixture");
assert.equal(process.env.DATABASE_URL,url.href);
delete process.env.POSTGRES_URL;delete process.env.POSTGRES_PRISMA_URL;
process.env.JWT_SECRET="disposable-receipt-test-secret";
const express=require("express"), jwt=require("jsonwebtoken"), esbuild=require("esbuild");
const db=require("../backend/dist/lib/prisma.js").default;
const email=require("../backend/dist/lib/email.js");
email.sendEmail=async()=>({sent:true,reason:"synthetic mock"});
const router=require("../backend/dist/routes/members.js").default;
const financeRouter=require("../backend/dist/routes/finance.js").default;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function ui(pageUrl,printMode=false){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"aea-receipt-browser-"));
 const child=spawn(process.env.BROWSER_PATH,["--headless","--no-sandbox","--disable-dev-shm-usage","--remote-debugging-port=0","--user-data-dir="+profile,"--window-size=390,844",pageUrl],{stdio:"ignore"});
 let socket;
 try{
  let port,page;const deadline=Date.now()+30000;
  while(Date.now()<deadline){if(child.exitCode!==null)throw Error("Browser exited");try{port=fs.readFileSync(path.join(profile,"DevToolsActivePort"),"utf8").split("\n")[0];break}catch{}await pause(100)}
  assert.ok(port);
  while(Date.now()<deadline){const pages=await(await fetch("http://127.0.0.1:"+port+"/json/list")).json();page=pages.find(x=>x.type==="page"&&x.url===pageUrl);if(page)break;await pause(100)}
  assert.ok(page);
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  let seq=0;const pending=new Map();
  socket.onmessage=e=>{const r=JSON.parse(String(e.data)),w=pending.get(r.id);if(w){pending.delete(r.id);r.error?w.reject(Error(JSON.stringify(r.error))):w.resolve(r.result)}};
  async function command(method,params={}){const id=++seq;const reply=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));socket.send(JSON.stringify({id,method,params}));return await Promise.race([reply,pause(12000).then(()=>{throw Error("Browser timeout: "+method)})])}
  async function evalJS(expression){return (await command("Runtime.evaluate",{expression,returnByValue:true})).result.value}
  async function until(expression){let value;for(let i=0;i<100;i++){value=await evalJS(expression);if(value)return value;await pause(100)}throw Error("UI condition unavailable: "+expression)}

  if(printMode){
   await until("document.body.dataset.ready==='yes'");
   await evalJS("document.getElementById('missing').click()");
   await until("window.lastAlert.includes('record changed')");
   assert.equal(await evalJS("window.generated"),"");
   await evalJS("window.lastAlert='';document.getElementById('stale').click()");
   await until("window.lastAlert.includes('record changed')");
   assert.equal(await evalJS("window.generated"),"");
   await evalJS("window.lastAlert='';document.getElementById('fresh').click()");
   await until("window.generated.includes('OFFICE RECORD COPY')");
   assert.equal(await evalJS("window.lastAlert"),"");
   const result=await evalJS("(()=>{const d=new DOMParser().parseFromString(window.generated,'text/html');return {copies:Array.from(d.querySelectorAll('.copytag')).map(x=>x.textContent),annex:!!d.querySelector('.evidence-sheet'),receipt:d.body.textContent.includes('FIXTURE-RCP'),life:d.body.textContent.includes('Lifetime Membership'),amount:d.body.textContent.includes('3,000'),audit:d.body.textContent.includes('Administrative approval')}})()");
   assert.deepEqual(result,{copies:["MEMBERSHIP COPY","OFFICE RECORD COPY"],annex:true,receipt:true,life:true,amount:true,audit:true});
   // Render the exact generated HTML without invoking the interactive OS print dialog.
   await evalJS("(()=>{const d=new DOMParser().parseFromString(window.generated,'text/html');d.querySelectorAll('script').forEach(x=>x.remove());document.replaceChild(document.importNode(d.documentElement,true),document.documentElement);return true})()");
   const pdf=await command("Page.printToPDF",{printBackground:true,preferCSSPageSize:true});
   const bytes=Buffer.from(pdf.data,"base64");
   assert.equal(bytes.subarray(0,4).toString(),"%PDF");
   assert.ok(bytes.length>1000);
   console.log("PASS: real registry response -> A4 guard rejects missing/stale revisions -> approved Membership Copy, Office Record Copy and audit annex rendered to PDF with original posted receipt.");
   return;
  }
  await until("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Apply verified receipt & correct category'))");
  await evalJS("(()=>{const input=document.querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Synthetic confirmed existing receipt');input.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
  await until("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Apply verified receipt & correct category')&&!b.disabled)");
  await evalJS("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Apply verified receipt & correct category')).click()");
  await until("document.body.dataset.saved==='yes'");
 }finally{socket?.close();child.kill()}
}
async function run(){
 const [identity]=await db.$queryRaw`SELECT current_database() AS name`;assert.equal(identity.name,"membership_receipt_fixture");
 await db.$executeRaw`ALTER TABLE "FinanceTransaction" ADD COLUMN "paymentSenderName" text, ADD COLUMN "proofUrl" text, ADD COLUMN "supportingDocuments" text`;
 const staff=await db.admin.create({data:{username:"synthetic-super",role:"super_admin",password:"unused"}});
 const limited=await db.admin.create({data:{username:"synthetic-admin",role:"admin",password:"unused"}});
 const auth=await db.authUser.create({data:{email:"fixture@example.invalid"}});
 const member=await db.member.create({data:{memberNo:"FIXTURE-MEMBER",fullName:"Synthetic Member",fatherName:"Fixture",cnic:"00000-0000000-0",dob:"1990-01-01",gender:"male",bloodGroup:"A+",email:"fixture@example.invalid",phone:"",whatsapp:"",address:"Fixture",city:"Fixture",district:"Fixture",province:"Fixture",occupation:"Fixture",education:"Fixture",membershipType:"life",paymentStatus:"pending",status:"pending",authUserId:auth.id,showOnWeb:false,showOnPortal:false,paymentProofUrl:"https://example.invalid/fixture"}});
 const draft=await db.formDraft.create({data:{authUserId:auth.id,formType:"membership",data:{fixture:true},paymentStatus:"pending",status:"submitted"}});
 const receipt=await db.financeTransaction.create({data:{transactionNo:"FIXTURE-TXN",receiptNo:"FIXTURE-RCP",type:"revenue",direction:"credit",memberId:member.id,partyName:"Synthetic Member",category:"Life Membership Fee",amount:3000,status:"posted"}});
 await db.$executeRaw`INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId","memberId",status,"financeTransactionId",category,amount) VALUES ('membership',${member.id},${member.id},'approved',${receipt.id},'Annual Membership Fee',1000)`;
 const token=jwt.sign({id:staff.id,role:staff.role},process.env.JWT_SECRET),lower=jwt.sign({id:limited.id,role:limited.role},process.env.JWT_SECRET);
 const app=express();app.use(express.json());
 // Same nested proxy mapping used by the existing frontend (fixture only).
 app.use((req,res,next)=>{if(req.url.startsWith("/api/__proxy__")){req.url=req.url.replace("/api/__proxy__","/api/").replaceAll("__","/")}next()});
 app.use("/api/members",router);
 app.use("/api/finance",financeRouter);
 const bundle=(await esbuild.build({stdin:{contents:"import React from 'react';import{createRoot}from'react-dom/client';import{MemberFeeReview}from './src/app/components/admin/ProtectedSummaryActions';sessionStorage.setItem('araian_admin_token',"+JSON.stringify(token)+");window.confirm=()=>true;createRoot(document.getElementById('app')).render(<MemberFeeReview member={"+JSON.stringify({id:member.id,membershipType:"life"})+"} canCorrect={true} onSaved={()=>document.body.dataset.saved='yes'}/>);",resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":JSON.stringify("production")},logLevel:"silent"})).outputFiles[0].text;
 app.get("/admin/fixture",(req,res)=>res.type("html").send('<!doctype html><meta name="viewport" content="width=device-width"><div id="app"></div><script src="/fixture.js"></script>'));
 app.get("/fixture.js",(req,res)=>res.type("js").send(bundle));

 const printBundle=(await esbuild.build({stdin:{contents:`import {fetchAdminMembers} from './src/app/lib/memberStore';import {printMemberFormV2} from './src/app/lib/memberPrint';sessionStorage.setItem('araian_admin_token',${JSON.stringify(token)});window.lastAlert='';window.generated='';window.alert=(message)=>{window.lastAlert=message};window.open=()=>({document:{open(){},write(html){window.generated=html},close(){}}});fetchAdminMembers().then(rows=>{const member=rows.find(x=>x.id===${JSON.stringify(member.id)});for(const kind of ['fresh','stale','missing']){const b=document.createElement('button');b.id=kind;b.textContent='A4 Form '+kind;b.onclick=()=>void printMemberFormV2(kind==='fresh'?member:{...member,updatedAt:kind==='stale'?'2000-01-01T00:00:00.000Z':undefined});document.body.appendChild(b)}document.body.dataset.ready='yes'});`,resolveDir:process.cwd(),loader:"ts"},bundle:true,write:false,platform:"browser",loader:{".png":"dataurl"},logLevel:"silent"})).outputFiles[0].text;
 app.get("/admin/print-fixture",(req,res)=>res.type("html").send('<!doctype html><meta name="viewport" content="width=device-width"><script defer src="/print-fixture.js"></script>'));
 app.get("/print-fixture.js",(req,res)=>res.type("js").send(printBundle));
 app.use((e,req,res,next)=>{console.error("Fixture API error",e.message);res.status(500).json({error:"fixture API error"})});
 const server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s))});
 try{
  const origin="http://127.0.0.1:"+server.address().port,endpoint="/api/members/"+member.id;
  async function call(path,body,who=token){const r=await fetch(origin+path,{method:body?"PATCH":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+who},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
  const review=await call(endpoint+"/fee-review?type=life");
  assert.equal(review.status,200);assert.equal(review.body.member.paymentStatus,"pending");assert.equal(review.body.postedCorrection.receiptId,receipt.id);
  const payload={type:"life",reason:"Synthetic approved existing evidence",expectedUpdatedAt:review.body.member.updatedAt,mode:"posted_receipt_correction",receiptId:receipt.id,expectedReceiptUpdatedAt:review.body.postedCorrection.updatedAt,confirmedPostedReceipt:true};
  const old=await call(endpoint,{paymentStatus:"submitted"});assert.equal(old.status,409);assert.match(old.body.error,/Finance already approved/);
  assert.equal((await call(endpoint+"/status",{status:"approved"})).status,400);
  assert.equal((await call(endpoint+"/membership-category",payload,lower)).status,403);
  assert.equal((await call(endpoint+"/membership-category",{...payload,confirmedPostedReceipt:undefined})).status,409);
  assert.equal((await call(endpoint+"/membership-category",{...payload,expectedReceiptUpdatedAt:"2000-01-01T00:00:00.000Z"})).status,409);
  assert.equal((await db.member.findUnique({where:{id:member.id}})).paymentStatus,"pending");
  await ui(origin+"/admin/fixture");
  const corrected=await db.member.findUnique({where:{id:member.id}});
  assert.equal(corrected.membershipType,"life");assert.equal(corrected.paymentStatus,"verified");assert.equal(corrected.status,"pending");assert.equal(corrected.memberNo,member.memberNo);assert.equal(corrected.paymentProofUrl,member.paymentProofUrl);assert.equal(corrected.showOnWeb,false);assert.equal(corrected.showOnPortal,false);
  assert.equal((await db.formDraft.findUnique({where:{id:draft.id}})).paymentStatus,"verified");
  assert.equal((await call(endpoint+"/membership-category",payload)).status,409);
  const approval=await call(endpoint+"/status",{status:"approved"});
  assert.equal(approval.status,200,JSON.stringify(approval.body));assert.equal(approval.body.status,"approved");assert.equal(approval.body.receipt.receiptNo,receipt.receiptNo);
  assert.equal(await db.financeTransaction.count(),1);assert.deepEqual(await db.financeTransaction.findUnique({where:{id:receipt.id}}),receipt);
  assert.equal(await db.revenueRecord.count(),0);
  const [submission]=await db.$queryRaw`SELECT status,category,amount,"financeTransactionId" FROM "PaymentSubmission"`;
  // AEA-068 category sync (owner decision 21 Dec 2026): the linked submission now mirrors its posted ledger
  // receipt so every record shows one category. Status and ledger link are unchanged; ledger untouched.
  assert.deepEqual(submission,{status:"approved",category:"Life Membership Fee",amount:3000,financeTransactionId:receipt.id});
  const [audit]=await db.$queryRaw`SELECT count(*)::int AS count FROM "MemberAuditLog" WHERE action='posted_receipt_category_corrected'`;
  assert.equal(audit.count,1);


  // GOV-03/09/11/14: authenticated list revision and evidence must agree;
  // public list must not disclose the internal record revision or private evidence.
  const registry=await call("/api/members?page=1&limit=100");
  assert.equal(registry.status,200);
  const row=registry.body.members.find(x=>x.id===member.id);
  const evidence=await call(endpoint+"/document-evidence");
  assert.equal(evidence.status,200);
  assert.equal(row.updatedAt,evidence.body.updatedAt);
  assert.equal(row.status,evidence.body.status);
  assert.equal(row.paymentStatus,evidence.body.paymentStatus);
  assert.ok(Number.isFinite(new Date(row.updatedAt).getTime()));
  const limitedRegistry=await call("/api/members?page=1&limit=100",undefined,lower);
  assert.equal(limitedRegistry.body.members.find(x=>x.id===member.id).updatedAt,row.updatedAt);
  await db.member.update({where:{id:member.id},data:{showOnWeb:true}});
  const publicList=await (await fetch(origin+"/api/members?page=1&limit=100")).json();
  const publicRow=publicList.members.find(x=>x.id===member.id);
  assert.ok(publicRow);assert.equal(Object.hasOwn(publicRow,"updatedAt"),false);assert.equal(Object.hasOwn(publicRow,"cnic"),false);
  const anonymous=await fetch(origin+endpoint+"/document-evidence");
  assert.ok([401,403].includes(anonymous.status));
  await ui(origin+"/admin/print-fixture",true);
  assert.deepEqual(await db.financeTransaction.findUnique({where:{id:receipt.id}}),receipt);
  assert.equal(await db.revenueRecord.count(),0);
  // Independent Finance edit -> member linkage: reject incomplete value atomically,
  // preserve original evidence and identity, and apply correction only for Super Admin.
  const second=await db.member.create({data:{memberNo:"FIXTURE-MEMBER-2",fullName:"Synthetic Ledger Member",fatherName:"Fixture",cnic:"00000-0000000-1",dob:"1990-01-01",gender:"male",bloodGroup:"A+",email:"fixture2@example.invalid",phone:"",whatsapp:"",address:"Fixture",city:"Fixture",district:"Fixture",province:"Fixture",occupation:"Fixture",education:"Fixture",membershipType:"ordinary",paymentStatus:"verified",status:"pending",showOnWeb:false,showOnPortal:false,paymentProofUrl:"https://example.invalid/fixture2"}});
  const secondReceipt=await db.financeTransaction.create({data:{transactionNo:"FIXTURE-TXN-2",receiptNo:"FIXTURE-RCP-2",type:"revenue",direction:"credit",memberId:second.id,partyName:second.fullName,category:"Annual Membership Fee",amount:1000,status:"posted"}});
  await db.$executeRaw`INSERT INTO "PaymentSubmission" ("sourceType","sourceRecordId","memberId",status,"financeTransactionId",category,amount) VALUES ('membership',${second.id},${second.id},'approved',${secondReceipt.id},'Annual Membership Fee',1000)`;
  const finPath="/api/finance/transactions/"+secondReceipt.id;
  const finPayload={type:"revenue",direction:"credit",memberId:second.id,partyName:second.fullName,category:"Life Membership Fee",amount:3000,proofUrl:"https://example.invalid/fixture2",correctionReason:"Synthetic verified fee correction",reconcileMembership:true};
  assert.equal((await call(finPath,finPayload,lower)).status,403);
  const insufficient=await call(finPath,{...finPayload,amount:2500});
  assert.equal(insufficient.status,409,JSON.stringify(insufficient.body));
  assert.deepEqual(await db.financeTransaction.findUnique({where:{id:secondReceipt.id}}),secondReceipt);
  assert.equal((await db.member.findUnique({where:{id:second.id}})).membershipType,"ordinary");
  assert.equal(await db.financeAuditLog.count({where:{transactionId:secondReceipt.id}}),0);
  assert.equal((await call(finPath,{...finPayload,memberId:member.id})).status,409);
  const fin=await call(finPath,finPayload);assert.equal(fin.status,200,JSON.stringify(fin.body));assert.equal(fin.body.membershipSynced,true);
  const linked=await db.member.findUnique({where:{id:second.id}});assert.equal(linked.membershipType,"life");assert.equal(linked.paymentStatus,"verified");assert.equal(linked.status,"pending");assert.equal(linked.memberNo,second.memberNo);assert.equal(linked.paymentProofUrl,second.paymentProofUrl);
  const revised=await db.financeTransaction.findUnique({where:{id:secondReceipt.id}});assert.equal(revised.amount,3000);assert.equal(revised.category,"Life Membership Fee");assert.equal(revised.id,secondReceipt.id);assert.equal(revised.receiptNo,secondReceipt.receiptNo);
  assert.equal(await db.financeAuditLog.count({where:{transactionId:secondReceipt.id}}),1);
  assert.equal(await db.financeTransaction.count(),2);assert.equal(await db.revenueRecord.count(),0);
  const [original]=await db.$queryRaw`SELECT status,category,amount,"financeTransactionId" FROM "PaymentSubmission" WHERE "sourceRecordId"=${second.id}`;assert.deepEqual(original,{status:"approved",category:"Life Membership Fee",amount:3000,financeTransactionId:secondReceipt.id}); // AEA-068 category sync: submission follows the corrected receipt
  const [totals]=await db.$queryRaw`SELECT sum(amount)::int AS total FROM "FinanceTransaction" WHERE status='posted'`;assert.equal(totals.total,6000);
  console.log("PASS: Finance edit and member correction atomic; invalid value and changed member rollback, role rejection, original receipt and submission preserved.");
  console.log("PASS: real PostgreSQL, approved original submission, corrected receipt, same-category Pending recovery, authenticated role checks, stale/repeated rejection, real React mobile click and existing-receipt membership approval; no duplicate revenue.");
 }finally{await new Promise(resolve=>server.close(resolve))}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
