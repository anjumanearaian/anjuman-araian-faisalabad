// GOV-05/09/11/12: dependency-free behavioral tests, synthetic DB and SMTP only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { stripTypeScriptTypes } = require("node:module");
function load(path, names, deps = {}, globals = {}) {
  let source = stripTypeScriptTypes(fs.readFileSync(path, "utf8"));
  source = source.replace(/import\s+([^;]+?)\s+from\s+["']([^"']+)["'];/g, (_, binding, name) => {
    if (!Object.hasOwn(deps, name)) throw Error("Unexpected import " + name);
    return "const " + binding.trim() + " = require(" + JSON.stringify(name) + ");";
  }).replace(/\bexport\s+(?=(?:async\s+)?function|const|let|class)/g, "");
  const context = { require: name => deps[name], Date, URL, Buffer, process: { env: {} }, ...globals };
  vm.runInNewContext(source + ";globalThis.result={" + names.join(",") + "};", context);
  return context.result;
}
// AEA-068: membership verification is shared with the historical membership policy.
const historicalPolicy = load("backend/lib/historicalMembershipPolicy.ts", ["membershipVerified", "historicalApprovalAllowed"]);
const { missingMembershipFields: missing } = load("backend/lib/membershipCompleteness.ts", ["missingMembershipFields"], { "./historicalMembershipPolicy": historicalPolicy });
const complete = { id:"synthetic-member", memberNo:"AAF-00001", fullName:"Synthetic Member", address:"Synthetic street",
  phone:"03001234567", email:"synthetic@example.test", cnic:"12345-1234567-1", dob:"1990-01-01",
  cnicFrontUrl:"/api/files/synthetic-front", cnicBackUrl:"/api/files/synthetic-back", paymentStatus:"verified",
  status:"approved", showOnWeb:true, visibility:"public", membershipType:"ordinary", organizationAssignments:[] };
assert.equal(missing(complete).length, 0);
for (const field of ["fullName","address","phone","email","cnic","dob","cnicFrontUrl","cnicBackUrl","paymentStatus"])
  assert.ok(missing({...complete,[field]:""}).length, field);
assert.ok(missing({...complete,dob:"2000-02-31"}).includes("Date of birth"));
for (const paymentStatus of ["submitted","pending","rejected","exempt",""]) assert.ok(missing({...complete,paymentStatus}).length);
for (const paymentStatus of ["verified","received","recorded"]) assert.equal(missing({...complete,paymentStatus}).length,0);
let row = complete;
const fakeCardDb = { $queryRaw:async()=>[], member:{findFirst:async()=>row}, governanceRoleMaster:{findMany:async()=>[]} };
const { cardAllowed, findPublicCard } = load("backend/serverless/memberCard.ts", ["cardAllowed","findPublicCard"], {
  "../lib/membershipCompleteness": { missingMembershipFields: missing },
  "../lib/prisma": fakeCardDb, "../assets/anjumanLogo": {ANJUMAN_LOGO_PNG_BASE64:""},
  "./memberCardQr": {verificationQrSvg:()=>""},
  "../lib/membershipFeeSchedule": { currentMembershipFees: async () => [] },
  "../lib/membershipCategory": load("backend/lib/membershipCategory.ts", ["isAddedCategory","membershipLabel","canonicalMembershipType","membershipCodeInput","MEMBERSHIP_CODES"])
});
assert.equal(cardAllowed(complete),true);
for(const change of [{status:"pending"},{status:"expired"},{showOnWeb:false,visibility:"private"},{isArchived:true},{dob:"2015-01-01"},{address:""},{paymentStatus:"pending"}])
  assert.equal(cardAllowed({...complete,...change}),false,JSON.stringify(change));
(async()=>{
  const publicCard = await findPublicCard("AAF-00001");
  assert.ok(publicCard);
  for(const key of ["email","phone","cnic","address","dob","paymentStatus","cnicFrontUrl","cnicBackUrl"])
    assert.ok(!Object.hasOwn(publicCard,key),key);
  row={...complete,cnic:""}; assert.equal(await findPublicCard("AAF-00001"),null);
  row=complete;
  let smtpResult = {accepted:["synthetic@example.test"],messageId:"synthetic-message"};
  const email = load("backend/lib/email.ts",["sendEmail"], {
    nodemailer:{createTransport:()=>({sendMail:async()=>smtpResult})}
  }, {process:{env:{SMTP_HOST:"smtp.example.test",SMTP_USER:"synthetic",SMTP_PASSWORD:"synthetic",NODE_ENV:"test"}}});
  let result=await email.sendEmail(complete.email,"synthetic","synthetic");
  assert.equal(result.sent,true); assert.equal(result.status,"smtp_accepted"); assert.equal(result.messageId,"synthetic-message");
  smtpResult={accepted:[],rejected:[complete.email]}; assert.equal((await email.sendEmail(complete.email,"synthetic","synthetic")).sent,false);
  smtpResult={accepted:["someone-else@example.test"]}; assert.equal((await email.sendEmail(complete.email,"synthetic","synthetic")).sent,false);
  smtpResult={accepted:[{address:complete.email.toUpperCase()}]}; assert.equal((await email.sendEmail(complete.email,"synthetic","synthetic")).sent,true);
  let enabled=false, ready=false, configured=true, claim=false, sends=0, mailFails=false, fresh=true, candidate={...complete,address:""};
  const outcomes=[];
  const db={
    async $queryRaw(strings,...params){
      const sql=strings.join("?");
      if(sql.includes("to_regclass"))return [{ready}];
      if(sql.includes("FOR UPDATE"))return [{id:candidate.id}];
      if(sql.includes('INSERT INTO public."ProfileCompletionReminderLedger"')) {
        if(claim)return [];
        claim=true; return [{memberId:candidate.id}];
      }
      if(sql.includes('JOIN public."ProfileCompletionReminderLedger"') && !sql.includes("LEFT JOIN")) return fresh?[candidate]:[];
      return [candidate];
    },
    async $executeRaw(strings,...params){outcomes.push(params);},
    async $transaction(fn){return fn(db);}
  };
  const run=load("backend/serverless/profileCompletionReminders.ts",["runProfileCompletionReminders"],{
    "../lib/prisma":db,"../lib/membershipCompleteness":{missingMembershipFields:missing},
    "../lib/email":{emailConfigured:()=>configured,emailFrame:(_t,b)=>b,sendEmail:async(to,_s,body)=>{
      sends++; assert.equal(to,complete.email);
      for(const value of [complete.cnic,complete.phone,complete.dob])assert.ok(!body.includes(value));
      assert.match(body,/Residential address/);
      if(mailFails)throw Error("synthetic ambiguous SMTP failure");
      return {sent:true};
    }}
  },{process:{env:{get PROFILE_COMPLETION_REMINDERS_ENABLED(){return enabled?"true":"false";}}}}).runProfileCompletionReminders;
  assert.equal((await run()).status,"disabled"); assert.equal(sends,0);
  enabled=true;assert.equal((await run()).status,"awaiting_ledger_install");
  ready=true;configured=false;assert.equal((await run()).status,"smtp_not_configured"); configured=true;
  assert.equal((await run(Date.now()-19000)).status,"deferred_time_budget");
  const concurrent=await Promise.all([run(),run()]);
  assert.equal(concurrent.reduce((n,r)=>n+r.sent,0),1); assert.equal(sends,1);
  await run(); assert.equal(sends,1);
  claim=false;fresh=false;assert.equal((await run()).skipped,1);assert.equal(sends,1);
  fresh=true;claim=false;candidate=complete;assert.equal((await run()).sent,0);assert.equal(sends,1);
  candidate={...complete,address:""};claim=false;mailFails=true;assert.equal((await run()).failed,1);
  await run();assert.equal(sends,2);
  assert.ok(outcomes.length);
  const hp=fs.readFileSync("backend/routes/homepage.ts","utf8");
  assert.match(hp,/canShareProfile: cardAllowed\(member\)/);
  assert.match(hp,/address, cnic, cnicFrontUrl, cnicBackUrl, paymentStatus, phone, email, \.\.\.safeMember/);
  const memberRoute=fs.readFileSync("backend/routes/members.ts","utf8");
  assert.match(memberRoute,/get\("\/notification-status", requireWelfareAdmin/);
  assert.match(memberRoute,/patch\("\/:id\/profile-reminder-preference", requireWelfareAdmin/);
  assert.match(fs.readFileSync("backend/sql/install-profile-completion-reminder-ledger.sql","utf8"),/ENABLE ROW LEVEL SECURITY/);
  console.log("PASS: mandatory-field/payment matrix, consent/approval/age withdrawal, private projection, SMTP recipient acceptance, disabled/schema/time gates, concurrent claims, completion/opt-out recheck and ambiguous failure suppression.");
})().catch(error=>{console.error(error);process.exitCode=1;});

// Historical official copy: source-sourced evidence only. No invented payment, actor or approval.
{
 const {documentClassification,historicalDocumentRows}=load("backend/lib/memberDocumentEvidence.ts",["documentClassification","historicalDocumentRows"]);
 const imported={paymentStatus:"recorded",status:"approved",updatedAt:new Date(),historical:null,approval:null};
 assert.match(documentClassification(imported),/Existing member.*not a new enrollment.*No new receipt or revenue/i);
 assert.match(JSON.stringify(historicalDocumentRows(imported)),/individual confirmation not on file/i);
 const event={id:"audit-123",actorName:"Synthetic Admin",actorRole:"super_admin",reason:"Private old register reference",createdAt:"2026-12-19T12:00:00Z"};
 const rows=JSON.stringify(historicalDocumentRows({...imported,historical:event,approval:event}));
 assert.match(rows,/audit-123/); assert.match(rows,/2026-12-19/);
 assert.doesNotMatch(rows,/Private old register reference|Synthetic Admin/);
 assert.doesNotMatch(JSON.stringify(historicalDocumentRows({...imported,paymentStatus:"pending",status:"pending",historical:event,approval:event})),/Existing member|audit-123/);
 const route=fs.readFileSync("backend/routes/members.ts","utf8");
 const print=fs.readFileSync("src/app/lib/memberPrint.ts","utf8");
 assert.match(route,/router\.get\("\/:id\/document-evidence", requireWelfareAdmin/);
 assert.match(route,/NOT m\."isArchived"/);
 assert.match(print,/recorded \? null : await findMembershipPayment/);
 assert.match(print,/evidence\.restrictedDetails/);
 assert.match(print,/audit trail is authoritative/);
 console.log("PASS: historical print classification, provenance privacy, protected route and no finance lookup.");
}
