// AEA-MAT-03 / GOV-03/04/09. Run after backend compilation. Synthetic data only.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,"..");
// 1. Affidavit: one approved text, identical on server and form; required wording present.
const strip=s=>s.replace(/^\/\/ Keep identical to .*$/m,"");
const be=fs.readFileSync(path.join(root,"backend/lib/matrimonialAffidavit.ts"),"utf8"),fe=fs.readFileSync(path.join(root,"src/app/lib/matrimonialAffidavit.ts"),"utf8");
assert.equal(strip(be),strip(fe),"affidavit text must be identical on server and form");
const aff=require("../backend/dist/lib/matrimonialAffidavit.js");
const ur=aff.AFFIDAVIT_UR.join(" "),en=aff.AFFIDAVIT_EN.join(" ");
for(const phrase of ["حاضر و ناظر","ختمِ نبوت","آخری نبی","درست اور اصل","چھپائی نہیں گئی","مجاز ہے"])assert.ok(ur.includes(phrase),phrase);
for(const phrase of ["Hazir-o-Nazir","Khatm-e-Nabuwwat","last Prophet","true and genuine","authorised to publish the basic facts"])assert.ok(en.includes(phrase),phrase);
// Version 3 (25 Dec 2026): the Anjuman publishes the basic facts, only connects families; checking, money matters and the marriage are the families' own.
assert.equal(aff.AFFIDAVIT_VERSION,"AEA-HALF-3");
for(const phrase of ["صرف خاندانوں کو آپس میں ملاتی ہے","وکلا کی فہرست","ذاتی معاملات","کوئی تعلق نہیں","ذمہ دار نہیں","کبھی عام نہیں کیے جائیں گے"])assert.ok(ur.includes(phrase),phrase);
for(const phrase of ["only connects families","list of its lawyers","personal matters","no connection","not responsible","checking them is not the Anjuman's responsibility"])assert.ok(en.includes(phrase),phrase);
assert.equal(aff.AFFIDAVIT_UR.length,aff.AFFIDAVIT_EN.length,"every Urdu line has a translation");
// Who signs decides the second line: the grown-up candidate, or a relative who takes responsibility under the own name.
for(const lang of ["ur","en"]){assert.equal(aff.affidavitLines("Self",lang).length,aff.AFFIDAVIT_UR.length+1);assert.notEqual(aff.affidavitLines("Self",lang)[1],aff.affidavitLines("Uncle",lang)[1]);}
for(const phrase of ["18 or older","I have asked the candidate","fully agrees","fully responsible"])assert.ok(aff.affidavitLines("Uncle","en")[1].includes(phrase),phrase);
assert.ok(aff.affidavitLines("Self","en")[1].includes("I am 18 or older"));
for(const r of ["Uncle","Aunt","Grandfather"])assert.ok(aff.AFFIDAVIT_RELATIONS.includes(r));
// Owner decision, 25 Dec 2026: families never read that a candidate is "verified".
process.env.DATABASE_URL||="postgresql://none@127.0.0.1:1/none"; // never contacted here
const {shareText}=require("../backend/dist/lib/matrimonialAlerts.js");
for(const f of ["src/app/components/matrimonial/RishtaList.tsx","src/app/pages/RishtaCardPage.tsx","src/app/pages/MatrimonialMemberOnlyPage.tsx","src/app/pages/MatrimonialRequestsPage.tsx","src/app/pages/MatrimonialMatchesPage.tsx","src/app/pages/MatrimonialPage.tsx","src/app/components/matrimonial/Biodata.tsx","src/app/lib/rishtaShare.ts"]){
  const words=[...fs.readFileSync(path.join(root,f),"utf8").replace(/^\s*\/\/.*$/gm,"").matchAll(/(["'`>])([^"'`<>{}]*\b(?:not )?verified\b[^"'`<>{}]*)/gi)].map(m=>m[2].trim()).filter(t=>!t.includes(";")&&/\s|^V/.test(t));
  assert.deepEqual(words,[],f+" shows the word verified");
}
assert.match(fs.readFileSync(path.join(root,"backend/routes/matrimonial.ts"),"utf8"),/obligation:z\.literal\(true\),affidavit\}\)\.strict\(\)/,"submission requires the signed affidavit");
// 2. Compulsory fee gate.
const {mandatoryFeeOutstanding}=require("../backend/dist/lib/advanceFeeControl.js");
assert.equal(mandatoryFeeOutstanding(true,5000,"pending"),true);
assert.equal(mandatoryFeeOutstanding(true,5000,"submitted"),true,"a submitted receipt is not Finance approval");
assert.equal(mandatoryFeeOutstanding(true,5000,"verified"),false);
assert.equal(mandatoryFeeOutstanding(true,5000,"received"),false);
assert.equal(mandatoryFeeOutstanding(true,0,"pending"),false,"free case is never blocked");
assert.equal(mandatoryFeeOutstanding(false,5000,"pending"),false,"switch OFF: approval not blocked by payment");
// 3. Basic card: only safe fields, only with permission.
const {basicCard,publicShareAllowed,profileCode}=require("../backend/dist/lib/matrimonialCard.js");
const base={id:"1a2b3c4d-0000-4000-8000-000000000001",name:"Synthetic Name",contact:"+923001234567",email:"x@example.com",photoUrl:"/api/matrimonial/private-file/p1",
  gender:"female",age:"26",city:"Faisalabad",country:"Pakistan",education:"MBA",profession:"Teacher",maritalStatus:"Never Married",heightCm:160,
  authUserId:"u1",relationToCandidate:"Self",applicationSource:"self_service",candidateConsent:true,candidateConsentAt:new Date().toISOString(),
  isActive:true,status:"approved",showOnPortal:true,verificationStatus:"identity_checked",
  profileData:{familySetup:"Joint",cnicFrontUrl:"/api/matrimonial/private-file/c1",family:{fatherName:"Secret Father",aboutMe:"private"}},
  preferenceData:{age:{min:27,max:33},education:{primary:["MS"]},profession:{primary:["Engineer"]}},
  privacyData:{shareGroup:true,broadLocation:true,showHeight:true,shareAgeRange:true,sharePreferences:true}};
assert.equal(profileCode(base.id),"AAF-MAT-1A2B3C4D");
assert.ok(publicShareAllowed(base));
const card=basicCard(base),json=JSON.stringify(card);
for(const secret of ["Synthetic Name","+923001234567","x@example.com","private-file","Secret Father","private","u1",base.id])assert.ok(!json.includes(secret),"card leaks "+secret);
assert.deepEqual([card.age,card.city,card.heightCm,card.preferredAge,card.preferredEducation,card.verified],["26","Faisalabad",160,"27–33","MS",true]);
assert.ok(!/verif|تصدیق/i.test(shareText(card,"en")+shareText(card,"ur")),"shared text never says verified");
assert.equal(card.url,"https://anjumanearaian.org/rishta/AAF-MAT-1A2B3C4D");
// Matrimonial 2.0 §4/§9: scoped verification wording, never a blanket "certified/verified by Anjuman".
assert.equal(card.verification.scope,"identity_documents");
assert.match(card.verification.en,/^Identity documents checked/);
assert.ok(!/certified|guarantee/i.test(card.verification.en));
assert.equal(basicCard({...base,verificationStatus:"committee_verified"}).verification.scope,"committee_review");
assert.equal(basicCard({...base,verificationStatus:"pending"}).verification,null);
const {concernTransitionAllowed,REFERENCE_OUTCOMES}=require("../backend/dist/lib/matrimonialSafeguards.js");
assert.ok(concernTransitionAllowed("received","under_review"));
assert.ok(!concernTransitionAllowed("resolved","under_review"),"closed concerns are not reopened silently");
assert.ok(!concernTransitionAllowed("received","escalated_to_police"),"unknown states refused");
assert.deepEqual([...REFERENCE_OUTCOMES],["verified","partially_verified","unable_to_verify","discrepancy_identified"]);
const hidden=basicCard({...base,privacyData:{shareGroup:true,broadLocation:false,showHeight:false}});
assert.deepEqual([hidden.city,hidden.heightCm,hidden.preferredAge,hidden.preferredEducation],[undefined,undefined,undefined,undefined],"privacy choices respected");
for(const change of [{privacyData:{shareGroup:false}},{status:"pending"},{showOnPortal:false},{isActive:false},{verificationStatus:"unverified"},{candidateConsent:false},{age:"17"},{relationToCandidate:"Father"}])
  assert.equal(publicShareAllowed({...base,...change}),false,"not public: "+JSON.stringify(change));
for(const leak of ["MBA call 0300-1234567","MS (0300 1234567)","BS, +92 300 1234567","Teacher x@mail.com","Visit www.example.com","Engineer example.pk"])
  assert.equal(basicCard({...base,education:leak,profession:leak}).education,undefined,"contact details never reach the public card: "+leak);
assert.equal(basicCard({...base,education:"MBA (Finance) 2019"}).education,"MBA (Finance) 2019","ordinary text with a year is kept");
assert.equal(basicCard({...base,profession:"<script>alert(1)</script>"}).profession,undefined,"markup is dropped");
console.log("PASS affidavit text, compulsory fee gate, scoped verification wording, concern and reference rules, basic card privacy");
