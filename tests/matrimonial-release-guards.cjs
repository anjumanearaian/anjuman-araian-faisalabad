const assert=require("node:assert/strict");
const {exactMatrimonialFeePayment,verificationChangeError}=require("../backend/dist/lib/matrimonialReleaseGuards.js");
assert.ok(exactMatrimonialFeePayment(5000,5000,"PKR"));
assert.ok(exactMatrimonialFeePayment(15000,15000,"PKR"));
for(const [q,a,c] of [[5000,1000,"PKR"],[5000,6000,"PKR"],[5000,5000,"USD"],[0,0,"PKR"],[5000,5000.01,"PKR"],[5000,"5000","PKR"]])assert.ok(!exactMatrimonialFeePayment(q,a,c));
const change=(requested,payment="verified",consent=true,adult=true,note="Office checked documents")=>verificationChangeError("pending",requested,payment,consent,adult,note,"Old note");
assert.equal(change("identity_checked"),null);
assert.equal(change("committee_verified"),null);
assert.ok(change("identity_checked","submitted"));
assert.ok(change("committee_verified","verified",false));
assert.ok(change("identity_checked","verified",true,false));
assert.ok(change("identity_checked","verified",true,true,"Old note"));
assert.ok(change("arbitrary_label"));
assert.equal(change("unable_to_verify","pending"),null);
assert.equal(verificationChangeError("historical","historical","pending",false,false,null,null),null);
console.log("17 payment and verification guard assertions passed");

const fs=require("node:fs");
const finance=fs.readFileSync("backend/routes/finance.ts","utf8");
assert.ok(finance.includes('req.body?.action==="matrimonial_cash_intake"'));
assert.ok(finance.includes("CASH-PENDING-"));
assert.ok(finance.includes("office_cash_intake_pending"));
assert.ok(finance.includes('if(submission.submittedByAdminId===who.id)'));
assert.ok(finance.includes('if(updatedCount!==1)'));
assert.ok(fs.readFileSync("src/app/pages/AdminFinancePage.tsx","utf8").includes("<MatrimonialCashIntake"));

assert.ok(finance.includes('proof?.category!=="finance-payment-proof"'));
assert.ok(fs.readFileSync("src/app/pages/CaseReport.tsx","utf8").includes("matrimonialCaseId="));

// MAT-APP-02: synthetic adult stored-record prerequisites. No live records.
const {sameCandidateRevision,storedApprovalBlockers}=require("../backend/dist/lib/matrimonialReleaseGuards.js");
const revision="2026-12-14T00:00:00.123Z";
assert.equal(sameCandidateRevision(revision,new Date(revision)),true);
assert.equal(sameCandidateRevision(revision,"2026-12-14T00:00:00.124Z"),false);
assert.equal(sameCandidateRevision(undefined,new Date(revision)),false);
assert.equal(sameCandidateRevision("invalid",revision),false);
assert.equal(sameCandidateRevision(revision,null),false);
const stored={isActive:true,verificationStatus:"identity_checked",paymentStatus:"verified",name:"Synthetic adult",city:"Test city",education:"Test education",profession:"Test profession",contact:"03000000000"};
assert.deepEqual(storedApprovalBlockers(stored,true),[]);
assert.ok(storedApprovalBlockers(stored,false).some(x=>x.includes("self-consent")));
assert.ok(storedApprovalBlockers({...stored,paymentStatus:"pending"},true).some(x=>x.includes("finance clearance")));
assert.ok(storedApprovalBlockers({...stored,verificationStatus:"pending"},true).some(x=>x.includes("identity verification")));
assert.ok(storedApprovalBlockers({...stored,isActive:false},true).some(x=>x.includes("Active candidate")));
assert.ok(storedApprovalBlockers({...stored,contact:""},true).some(x=>x.includes("private contact")));
assert.deepEqual(storedApprovalBlockers({...stored,optionalFamilyDetails:undefined},true),[]);
assert.deepEqual(storedApprovalBlockers({...stored,paymentStatus:"received"},true),[]);
assert.ok(storedApprovalBlockers({...stored,paymentStatus:"waived"},true).length>0);
console.log("14 stored approval and revision assertions passed (preliminary prerequisites only)");

// Run real HTTP/JWT regression using isolated DB/SMTP doubles.
require("node:child_process").execFileSync(process.execPath,["tests/matrimonial-admin-http.cjs"],{stdio:"inherit"});
