// AEA-MAT-02 / GOV-04. Owner decision 22 Dec 2026: fees may be 0, a free period may run until a date,
// and rates may later be raised or lowered. Run after backend compilation.
const assert=require("node:assert/strict");
const {validFreeUntil,freePeriodActive,matrimonialQuote,karachiToday}=require("../backend/dist/lib/matrimonialBaselinePolicy.js");
const {validFee,validAmount,caseFeeChangeError,account}=require("../backend/dist/lib/matrimonialAccount.js");
const today="2026-12-22";
// Free period date rules (Asia/Karachi calendar date).
assert.ok(validFreeUntil("2026-12-22",today),"today is allowed");
assert.ok(validFreeUntil("2027-06-30",today));
for(const bad of ["2026-12-21","2027-02-30","30-06-2027","",null,undefined,20270630,"2030-01-01"])assert.ok(!validFreeUntil(bad,today),String(bad));
assert.ok(freePeriodActive("2027-06-30",today));
assert.ok(freePeriodActive("2026-12-22",today),"free through the last day");
assert.ok(!freePeriodActive("2026-12-21",today),"ended yesterday");
assert.ok(!freePeriodActive(null,today));
// One quote rule for every new case.
const rates={member:5000,nonMember:15000,freeUntil:"2027-06-30"};
assert.deepEqual(matrimonialQuote(rates,true,today),{fee:0,basis:"free_period",freeUntil:"2027-06-30"});
assert.deepEqual(matrimonialQuote(rates,false,today),{fee:0,basis:"free_period",freeUntil:"2027-06-30"});
assert.equal(matrimonialQuote(rates,true,"2027-07-01").fee,5000,"member rate resumes after the free period");
assert.equal(matrimonialQuote(rates,false,"2027-07-01").fee,15000,"non-member rate resumes after the free period");
assert.equal(matrimonialQuote({member:0,nonMember:2000,freeUntil:null},true,today).basis,"free_rate");
assert.equal(matrimonialQuote({member:0,nonMember:2000,freeUntil:null},false,today).fee,2000);
assert.match(karachiToday(Date.parse("2026-12-21T19:30:00Z")),/^2026-12-22$/,"Pakistan date, not UTC");
// Case fee values.
assert.ok(validFee(0)&&validFee(15000));
for(const v of [-1,1.5,"0",NaN,1e10])assert.ok(!validFee(v));
assert.ok(!validAmount(0),"payments themselves must still be positive");
// Per-case revisions: up or down, never below money received, never during a pending receipt.
assert.match(caseFeeChangeError(0,15000,0,false,"super_admin",15000,0),/two-person fee waiver/,"making a case free needs Super Admin + Finance (owner decision 2026-12-22)");
assert.equal(caseFeeChangeError(20000,15000,3000,false,"super_admin",15000,0),null,"Super Admin may raise a fee");
assert.equal(caseFeeChangeError(5000,0,0,false,"super_admin",0,0),null,"a free case can be given a fee later");
assert.match(caseFeeChangeError(2000,15000,3000,false,"super_admin",15000,0),/already received/);
assert.match(caseFeeChangeError(0,15000,3000,false,"super_admin",15000,0),/already received/);
assert.match(caseFeeChangeError(10000,15000,0,true,"super_admin",15000,0),/pending receipts/);
assert.match(caseFeeChangeError(15000,15000,0,false,"super_admin",15000,0),/unchanged/);
assert.match(caseFeeChangeError(0,15000,0,false,"admin",15000,20000),/two-person fee waiver/);
assert.match(caseFeeChangeError(16000,15000,0,false,"admin",15000,20000),/Only the Super Admin can raise/);
assert.equal(caseFeeChangeError(12000,15000,0,false,"admin",15000,5000),null,"delegated discount within limit");
assert.match(caseFeeChangeError(8000,15000,0,false,"admin",15000,5000),/delegated discount/);
assert.match(caseFeeChangeError(-5,15000,0,false,"super_admin",15000,0),/whole-rupee/);
(async()=>{
  // Free case balance: nothing due; recorded money on a free case must be reconciled by Finance.
  assert.deepEqual(await account({$queryRaw:async()=>[{paid:0,invalid:0}]},{id:"x",feeAmount:0,paymentStatus:"pending"}),{paid:0,due:0,fee:0});
  await assert.rejects(account({$queryRaw:async()=>[{paid:1000,invalid:0}]},{id:"x",feeAmount:0,paymentStatus:"pending"}));
  await assert.rejects(account({$queryRaw:async()=>[{paid:0,invalid:1}]},{id:"x",feeAmount:0,paymentStatus:"pending"}));
  console.log("PASS free period, zero fee and fee revision rules");
})();
