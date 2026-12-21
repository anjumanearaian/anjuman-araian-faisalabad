// Run with Node 22.18+ (native TypeScript stripping).
const assert = require("node:assert/strict");
const { officeProfilePatch, missingOfficeFields, officeMemberView, officeContactReadback } = require("../src/app/lib/memberOfficeEdit.ts");
const old = { fullName:"Test Person", fatherName:"", cnic:"", phone:"", email:"", paymentStatus:"recorded", paymentProofUrl:"historical.pdf", gender:"male", province:"Punjab", city:"", district:"", education:"Other", educationDetail:"", occupation:"Other", occupationDetail:"", familyInfo:{childrenCount:"2",childrenDetails:"legacy notes"}, children:[{id:"child-1",fullName:""}], referrerMemberId:"", referralStatus:"not_provided", status:"approved" };
const form = {...old,email:"fixture@example.test"};
const payload = {...form, children:[], familyInfo:{childrenCount:"0",childrenDetails:""}, district:"default", education:"Other", occupation:"Other", referrerMemberId:null};
delete payload.status; delete payload.educationDetail; delete payload.occupationDetail;
assert.deepEqual(officeProfilePatch(old,form,payload),{email:"fixture@example.test"});
assert.deepEqual(missingOfficeFields(form,old),[]);
assert.deepEqual(missingOfficeFields(form),["fatherName","cnic","phone"]);
assert.deepEqual(missingOfficeFields({...old,fullName:""},old),["fullName"]);
assert.deepEqual(officeProfilePatch(old,old,payload),{});
const edited = {...old, educationDetail:"Veterinary Science", city:"Faisalabad", district:"Faisalabad"};
assert.deepEqual(officeProfilePatch(old,edited,{...edited,education:"Other: Veterinary Science"}),{education:"Other: Veterinary Science",city:"Faisalabad",district:"Faisalabad"});
const proof = {...old,paymentProofUrl:"new.pdf"};
assert.deepEqual(officeProfilePatch(old,proof,proof),{paymentProofUrl:"new.pdf"}); // explicit edit not silently dropped; API still protects history
const children = {...old,children:[{id:"child-1",fullName:"Fixture Child"}]};
assert.deepEqual(officeProfilePatch(old,children,{...children,familyInfo:{childrenCount:"1"}}),{familyInfo:{childrenCount:"1"},children:children.children});
assert.equal(officeMemberView("historical",true),"historical");
assert.equal(officeMemberView("historical",false),"members");
assert.equal(officeMemberView("archived",false),"members");
assert.equal(officeMemberView("notifications",false),"notifications");
assert.equal(officeMemberView("unknown",true),"members");
assert.equal(officeContactReadback({email:"FIXTURE@example.test"},{email:"fixture@example.test"}),true);
assert.equal(officeContactReadback({email:"old@example.test"},{email:"fixture@example.test"}),false);
assert.equal(officeContactReadback({phone:"old",email:"fixture@example.test"},{email:"fixture@example.test"}),true);
console.log("16 office edit, readback and protected-tab assertions passed");
