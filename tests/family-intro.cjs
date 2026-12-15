const assert=require('node:assert/strict');
const {ready,binding,summarize,validChange}=require('../backend/dist/lib/familyIntro');
const a={id:'one',authUserId:'a',age:'27',relationToCandidate:'Self',applicationSource:'self_service',candidateConsent:true,candidateConsentAt:'2025-12-31T00:00:00Z',showOnPortal:true,isActive:true,status:'approved',verificationStatus:'identity_checked',paymentStatus:'verified',privacyData:{privateIntro:true,contactVisibility:'mutual_interest'}};
const b={...a,id:'two',authUserId:'b'};
assert.ok(ready(a));
for(const bad of [{age:17},{authUserId:null},{candidateConsent:false},{candidateConsentAt:null},{candidateConsentAt:'invalid'},{relationToCandidate:'Mother'},{applicationSource:'admin_manual'},{isActive:false},{verificationStatus:'unverified'},{status:'pending'},{showOnPortal:false},{privacyData:{privateIntro:true,contactVisibility:'admin_only'}}]) assert.ok(!ready({...a,...bad}));
assert.ok(ready({...a,paymentStatus:'pending'}));
const events=[],key=binding([a,b]),now=Date.UTC(2026,0,1);
function add(actorId,action,payload=key){events.unshift({actorId,action,payload,stamp:new Date(now)})}
function state(x='a',k=key){return summarize(events,x,x==='a'?'b':'a',k)}
const valid=(x,action,date)=>validChange(state(x),action,date,now);
add('a','allow');add('b','note','private');
assert.equal(state().mutual,false);
assert.ok(!JSON.stringify(state()).includes('private'));
assert.equal(state('b').note,'private');
assert.ok(!valid('a','propose','2026-09-01'));
add('b','allow');
assert.ok(state().mutual);
assert.ok(!state('a',binding([a,{...b,email:'changed@example.test'}])).mutual);
for(const d of ['2026-02-30','2025-12-01','xyz'])assert.ok(!valid('a','propose',d));
const d='2026-09-01';
assert.ok(valid('a','propose',d));add('a','propose',d);
assert.ok(!valid('a','confirm',d));assert.ok(!valid('b','confirm','2026-09-02'));
assert.ok(valid('b','confirm',d));add('b','confirm',d);
assert.ok(state().confirmed);assert.ok(!valid('b','confirm',d));
add('a','withdraw');assert.ok(!state('b').mutual);assert.ok(!state().date);
add('a','allow');assert.ok(!state().date);
assert.ok(!JSON.stringify(state()).includes(key));
console.log("Family introduction policy tests passed");
