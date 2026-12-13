// Run after backend build. GOV-03/09/11.
const assert = require("node:assert/strict");
const {normalizeReferenceIntake} = require("../backend/dist/lib/matrimonialReferenceIntake.js");
const first={name:"Synthetic A",profession:"Teacher",phone:"03001234567",city:"Test city",memberVerified:true,memberPhone:"forged",verificationStatus:"verified"};
const second={name:"Synthetic B",profession:"Engineer",phone:"03111234567",city:"Test city"};
const refs=normalizeReferenceIntake([first,second]);
assert.equal(refs.length,2);
assert.equal(refs[0].verificationStatus,"unverified");
assert.equal(refs[0].memberVerified,false);
assert.equal(refs[0].verifiedAt,null);
assert.equal("memberPhone" in refs[0],false);
assert.throws(()=>normalizeReferenceIntake([first,{...second,phone:"+923001234567"}]));
assert.throws(()=>normalizeReferenceIntake([first]));
assert.throws(()=>normalizeReferenceIntake([first,{...second,phone:"123"}]));
assert.throws(()=>normalizeReferenceIntake(Array(9).fill(first)));
console.log("Reference intake: 9 assertions passed");
