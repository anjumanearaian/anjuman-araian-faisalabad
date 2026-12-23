const assert=require("node:assert/strict");
const {recordedAdultSelfConsent,adultMatchReviewAllowed,adultPairReviewAllowed,fieldReleaseAllowed}=require("../backend/dist/lib/matrimonialConsentGate.js");
const a={id:"synthetic-a",authUserId:"synthetic-owner-a",relationToCandidate:"Self",applicationSource:"self_service",age:"25",candidateConsent:true,candidateConsentAt:"2026-12-01T00:00:00Z",isActive:true,status:"approved",showOnPortal:true,paymentStatus:"verified",verificationStatus:"identity_checked",privacyData:{photoVisibility:"mutual_interest",contactVisibility:"mutual_interest"}};
const b={...a,id:"synthetic-b",authUserId:"synthetic-owner-b"};
assert.equal(adultMatchReviewAllowed(a),true);
assert.equal(adultMatchReviewAllowed({...a,paymentStatus:"submitted"}),true);
for(const change of [{age:"17"},{age:"111"},{candidateConsent:false},{candidateConsentAt:null},{candidateConsentAt:"invalid"},{relationToCandidate:"Mother"},{applicationSource:"guardian_service"},{applicationSource:"admin_manual"},{authUserId:null},{isActive:false},{showOnPortal:false},{status:"pending"},{verificationStatus:"pending"}])assert.equal(adultMatchReviewAllowed({...a,...change}),false);
assert.equal(adultPairReviewAllowed(a,b),true);
assert.equal(adultPairReviewAllowed(a,{...b,authUserId:a.authUserId}),false);
assert.equal(fieldReleaseAllowed(a,b,"contact"),true);
assert.equal(fieldReleaseAllowed(a,{...b,privacyData:{}},"contact"),false);
assert.equal(fieldReleaseAllowed(a,{...b,privacyData:{photoVisibility:"admin_only"}},"photo"),false);
assert.equal(fieldReleaseAllowed(a,{...b,candidateConsent:false},"photo"),false);
// A relative's file: the named declaration or the office's own question counts; a refusal always blocks.
const at="2026-12-23T00:00:00Z",yes={agreed:true,by:"x",at},g={...a,relationToCandidate:"Sister",applicationSource:"guardian_service",profileData:{familyConsent:yes}};
assert.equal(recordedAdultSelfConsent(g),true);assert.equal(adultMatchReviewAllowed(g),true);
assert.equal(recordedAdultSelfConsent({...g,profileData:{officeConsent:yes}}),true);
for(const change of [{profileData:{}},{profileData:{familyConsent:yes,officeConsent:{...yes,agreed:false}}},{profileData:{familyConsent:{agreed:true,at}}},{candidateConsent:false},{age:"17"},{relationToCandidate:"Self"},{relationToCandidate:"Neighbour"},{applicationSource:"admin_manual"},{authUserId:null}])assert.equal(recordedAdultSelfConsent({...g,...change}),false,JSON.stringify(change));
console.log("21 synthetic interim consent-gate assertions passed");
