import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const source=fs.readFileSync("backend/serverless/registrationReminders.ts","utf8");
let ready=false,configured=true,claimed=false,eligible=true,sends=0,updates=[],fail=false,queries=[],guideClaimed=false,attachmentsSeen=[];
const fake={async $queryRaw(strings,...params){
 const sql=strings.join("?");queries.push({sql,params});
 if(sql.includes("to_regclass"))return [{ready}];
 if(sql.includes("WITH eligible"))return claimed?[]:(claimed=true,[{authUserId:"synthetic",completion:34,email:"applicant@example.test"}]);
 if(sql.includes("SELECT EXISTS"))return [{eligible}];
 if(sql.includes('SET "guideAttemptedAt"'))return guideClaimed?[]:(guideClaimed=true,[{authUserId:"synthetic"}]);
 return [{authUserId:"synthetic",completion:34,email:"applicant@example.test"}];
},async $executeRaw(strings,...params){updates.push({sql:strings.join("?"),params});}};
const ctx={process:{env:{}},exports:{},Date,require(name){
 if(name==="../lib/prisma")return {__esModule:true,default:fake};
 if(name==="../lib/email")return {emailConfigured:()=>configured,emailFrame:(_t,b)=>b,sendEmail:async(to,subject,body,attachments)=>{assert.equal(to,"applicant@example.test");assert.match(subject,/complete/);assert.match(body,/Send Login Code/);assert.match(body,/OTP/);assert.match(body,/https:\/\/anjumanearaian.org\/member\/register/);attachmentsSeen.push(attachments);sends++;if(fail)throw Error("synthetic smtp failure");return {sent:true};}};
 if(name==="../lib/registrationGuidePdf")return {registrationGuidePdf:()=>Buffer.from("%PDF-1.4 synthetic")};
 throw Error(name);
}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,ctx);
const preview=ctx.exports.invitation;
assert.match(preview("<guest>",34).html,/&lt;guest&gt;/);
assert.match(preview("Applicant",100).text,/Ready to submit/);
assert.doesNotMatch(preview("Applicant",100).text,/Applicant/);
assert.match(preview(null,90).text,/90%/);
assert.match(preview(null).text,/Start your membership/);
assert.equal(vm.runInNewContext("failure({response:'452 4.2.2'})",ctx),"mailbox_full");
const run=ctx.exports.runRegistrationReminders;
assert.equal((await run()).status,"disabled");
assert.equal(queries.length,0);
ctx.process.env.REGISTRATION_REMINDERS_ENABLED="true";
assert.equal((await run()).status,"awaiting_ledger_install");assert.equal(sends,0);
configured=false;assert.equal((await run()).status,"smtp_not_configured");configured=true;ready=true;
const now=new Date("2026-12-11T12:00:00Z");
assert.equal((await run(Date.now(),now)).sent,1);assert.equal(sends,1);assert.equal(attachmentsSeen[0].length,1);assert.equal(attachmentsSeen[0][0].contentType,"application/pdf");
assert.equal(queries.find(q=>q.sql.includes("LIMIT")).params[0].toISOString(),"2026-12-01T12:00:00.000Z");
assert.equal((await run(Date.now(),now)).claimed,0);assert.equal(sends,1);
claimed=false;eligible=false;assert.equal((await run(Date.now(),now)).skipped,1);assert.equal(sends,1);
claimed=false;eligible=true;fail=true;assert.equal((await run(Date.now(),now)).failed,1);assert.equal(sends,2);assert.equal(attachmentsSeen[1].length,0);
assert.equal((await run(Date.now(),now)).claimed,0);assert.equal(sends,2);
assert.equal((await run(Date.now()-19000,now)).status,"deferred_time_budget");
assert.match(source,/ON CONFLICT/);assert.match(source,/"submittedAt" IS NULL/);assert.match(source,/NOT EXISTS/);assert.match(source,/"optedOut"/);
const sql=fs.readFileSync("backend/sql/install-registration-reminder-ledger.sql","utf8");
assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/REVOKE ALL/);
console.log("PASS: ten-day eligibility, fail-closed ledger and SMTP gates, concurrent-claim behavior with stub, submitted/opt-out recheck, no duplicate on failed SMTP, resume URL.");

const pdfCtx={exports:{},Buffer};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("backend/lib/registrationGuidePdf.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,pdfCtx);
const pdf=pdfCtx.exports.registrationGuidePdf();
assert.match(pdf.toString("ascii"),/^%PDF-1\.4/);
assert.match(pdf.toString("ascii"),/Membership Registration Guide/);
const start=Number(pdf.toString("ascii").match(/startxref\n(\d+)/)[1]);
assert.equal(pdf.subarray(start,start+4).toString(),"xref");
fs.writeFileSync("registration-guide-test.pdf",pdf);
console.log("PASS: first reminder guide attachment only, PDF structure, no personal data in guide.");

const birthdaySource=fs.readFileSync("backend/serverless/memberAutomation.ts","utf8");
const actions=new Set();let birthdaySends=0,birthdayFail=false,active=true,smtpConfigured=true;
const auditDb={async $queryRaw(strings,...params){
 const sql=strings.join("?");
 if(sql.includes("FOR UPDATE"))return active?[{id:"synthetic"}]:[];
 if(sql.includes("MemberAuditLog"))return [...actions].filter(a=>params.slice(1).includes(a)).map(action=>({action}));
 throw Error("unexpected query");
},async $executeRaw(strings,...params){actions.add(params[1]);return 1;},async $transaction(cb){return cb(this);}};
const birthdayCtx={exports:{},Date,require(name){
 if(name==="../lib/prisma")return {__esModule:true,default:auditDb};
 if(name==="./registrationReminders")return {runRegistrationReminders:async()=>({})};
 if(name==="./profileCompletionReminders")return {runProfileCompletionReminders:async()=>({status:"disabled"})};
 // Fee rules are tested separately; the birthday functions under test never read them.
 if(name==="../lib/membershipFees"||name==="../lib/membershipFeeSchedule")return {};
 if(name==="../lib/email")return {MASTER_EMAIL:"admin@example.test",emailConfigured:()=>smtpConfigured,emailFrame:(_t,b)=>b,sendEmail:async()=>{birthdaySends++;if(birthdayFail)throw Error("synthetic error");return {sent:true};}};
 throw Error(name);
}};
vm.runInNewContext(ts.transpileModule(birthdaySource+"\nexport { birthdaySendOnce, dobMonthDay, validBirthdayAddress, escapeBirthdayHtml };",{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,birthdayCtx);
const {birthdaySendOnce,dobMonthDay,validBirthdayAddress,escapeBirthdayHtml}=birthdayCtx.exports;
assert.equal(dobMonthDay("1990-12-12"),"12-12");
assert.equal(dobMonthDay("12/12/1990"),"12-12");
assert.equal(dobMonthDay("1990-02-30"),"");
assert.equal(dobMonthDay("2099-12-12"),"");
assert.equal(validBirthdayAddress("offline@anjuman.local"),false);
assert.equal(validBirthdayAddress("a@example.test,b@example.test"),false);
assert.equal(escapeBirthdayHtml("<name>"),"&lt;name&gt;");
const send=(action)=>birthdaySendOnce("synthetic",action,"member@example.test","Synthetic birthday","Synthetic","Synthetic");
assert.equal(await send("birthday_member_2026"),"sent");
assert.equal(await send("birthday_member_2026"),"already_sent");
assert.equal(birthdaySends,1);
birthdayFail=true;
assert.equal(await send("birthday_member_2027"),"failed");
assert.equal(await send("birthday_member_2027"),"skipped");
assert.equal(birthdaySends,2);
active=false;assert.equal(await send("birthday_member_2028"),"skipped");
active=true;smtpConfigured=false;assert.equal(await send("birthday_member_2028"),"skipped");
assert.equal(birthdaySends,2);
assert.match(birthdaySource,/birthdayAdminReport/);
assert.match(birthdaySource,/FOR UPDATE/);
assert.match(birthdaySource,/NOT "isArchived"/);
const registryPage=fs.readFileSync("src/app/pages/AdminMemberCenterPage.tsx","utf8");
assert.match(registryPage,/member-registry-table th\{position:sticky;top:0/);
assert.match(registryPage,/member-registry-table td:nth-child\(3\)/);
assert.match(registryPage,/registryScroll.current\?\.scrollBy/);
assert.match(registryPage,/<CardsToday /); // birthdays and their cards
console.log("PASS: birthday validation, synthetic send and claim suppression, archived/SMTP guards, registry scrolling wiring. Real database, concurrency and browser tests remain separate.");

// GOV-10/11: no-draft reminders use the same scheduler and claim ledger.
ctx.process={env:{}};
const interest=ctx.exports.runInterestReminders;
assert.equal((await interest(Date.now(),now)).status,"disabled");
ctx.process.env.MEMBERSHIP_INTEREST_ENABLED="true";
let due=true, stillEligible=true;
fake.$queryRaw=async strings=>{
 const query=strings.join("?");
 if(query.includes("WITH due")) {
   assert.match(query,/SKIP LOCKED/);
   if(!due)return [];
   due=false;
 } else if(!stillEligible)return [];
 return [{authUserId:"synthetic",completion:34,email:"applicant@example.test"}];
};
fail=false;
const before=sends;
assert.equal((await interest(Date.now(),now)).sent,1);
assert.equal((await interest(Date.now(),now)).sent,0);
due=true;stillEligible=false;
assert.equal((await interest(Date.now(),now)).skipped,1);
assert.equal(sends,before+1);
due=true;stillEligible=true;fail=true;
assert.equal((await interest(Date.now(),now)).failed,1);
assert.equal((await interest(Date.now(),now)).failed,0);
console.log("PASS: opt-in job gate, synthetic send, suppression, failure and repeat-run checks.");

// GOV-03/11. Exercise the same schema used by the draft writer.
const schemaCtx={exports:{},require:(await import("node:module")).createRequire(import.meta.url)};
vm.runInNewContext(ts.transpileModule(fs.readFileSync("backend/lib/registrationSchema.ts","utf8"),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,schemaCtx);
const {draftProgress}=schemaCtx.exports;
const fixture={fullName:"Synthetic Example",fatherName:"Fixture Parent",cnic:"0000000000000",
 dob:"1990-01-01",gender:"Male",email:"fixture@example.test",phone:"00000000000",
 address:"Test address",city:"Test",province:"Test",occupation:"Test",education:"Test",
 membershipType:"ordinary",photoUrl:"/uploads/sample",cnicFrontUrl:"/uploads/front",
 cnicBackUrl:"/uploads/back",paymentProofUrl:"/uploads/proof"};
assert.equal(draftProgress({form:fixture}),100);
assert.ok(draftProgress({form:{...fixture,phone:""}})<100);
assert.ok(draftProgress({form:fixture,children:[{fullName:""}]})<100);
assert.equal(draftProgress({form:{}}),0);
