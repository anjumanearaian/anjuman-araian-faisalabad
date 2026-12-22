const assert=require("node:assert/strict");
const {validMatrimonialRates,canApproveMatrimonialRate}=require("../backend/dist/lib/matrimonialBaselinePolicy.js");
assert.ok(validMatrimonialRates(5000,15000));
assert.ok(validMatrimonialRates(6000,14000));
// AEA-MAT-02: 0 is a valid approved rate (free service); negatives, fractions and strings are not.
assert.ok(validMatrimonialRates(0,15000));
assert.ok(validMatrimonialRates(0,0));
for(const [a,b] of [[-1,1000],[1.5,15000],["5000",15000],[5000,1000000001],[NaN,15000],[5000,-1],[null,0]])assert.ok(!validMatrimonialRates(a,b));
assert.ok(canApproveMatrimonialRate("b","finance_secretary","a","v1","v1"));
assert.ok(canApproveMatrimonialRate("b","super_admin","a","v1","v1"));
assert.ok(!canApproveMatrimonialRate("a","super_admin","a","v1","v1"));
assert.ok(!canApproveMatrimonialRate("b","assistant_finance_secretary","a","v1","v1"));
assert.ok(!canApproveMatrimonialRate("b","finance_secretary","a","v1","v2"));
assert.ok(!canApproveMatrimonialRate("","super_admin","a","v1","v1"));
console.log("14 rate policy assertions passed");

const {canSingleOfficerReview}=require("../backend/dist/lib/matrimonialBaselinePolicy.js");
assert.ok(canSingleOfficerReview("a","super_admin","a","Temporary single office",true));
assert.ok(!canSingleOfficerReview("a","admin","a","Temporary single office",true));
assert.ok(!canSingleOfficerReview("a","finance_secretary","a","Temporary single office",true));
assert.ok(!canSingleOfficerReview("a","super_admin","a","short",true));
assert.ok(!canSingleOfficerReview("a","super_admin","a","Temporary single office",false));
assert.ok(!canSingleOfficerReview("a","super_admin","b","Temporary single office",true));
