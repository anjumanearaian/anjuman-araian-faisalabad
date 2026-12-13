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
