// Execute after backend compilation: node tests/matrimonial-baseline-policy.cjs
const assert = require("node:assert/strict");
const {matrimonialInitialFee, isAdultCandidateAge} = require("../backend/dist/lib/matrimonialBaselinePolicy.js");
assert.equal(matrimonialInitialFee(true), 5000);
assert.equal(matrimonialInitialFee(false), 15000);
assert.equal(matrimonialInitialFee(true, 3000), 3000);
assert.equal(matrimonialInitialFee(false, 5000), 5000);
assert.equal(matrimonialInitialFee(false, 0), 0);
for (const value of ["18","30","110"," 18 "]) assert.equal(isAdultCandidateAge(value), true);
for (const value of ["17","NaN","18.5","1e2","111","",null,undefined]) assert.equal(isAdultCandidateAge(value), false);
console.log("Default fee, historical fee preservation and adult eligibility tests passed");
