// Owner decision 2026-12-22: in the "contact_closure" stage, registration, review and matching stay free;
// contact details are shown and the file closes only after Finance verifies the fee. Waivers need
// two people (Super Admin + Finance).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const esbuild = require("esbuild");
const load = (entry) => { const mod = { exports: {} }; new Function("module", "exports", "require", esbuild.buildSync({ entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node", external: ["@prisma/client"] }).outputFiles[0].text)(mod, mod.exports, require); return mod.exports; };
const fc = load("backend/lib/advanceFeeControl.ts");

assert.equal(fc.advanceFeeStage("contact_closure"), "contact_closure");
assert.throws(() => fc.advanceFeeStage("anything_else"));
const on = { mandatoryAdvance: true, advanceStage: "contact_closure" };
const early = { mandatoryAdvance: true, advanceStage: "office_processing" };
const off = { mandatoryAdvance: false, advanceStage: "contact_closure" };
assert.equal(fc.feeBlocksApproval(on), false, "approval and matching are free in contact_closure");
assert.equal(fc.feeBlocksApproval(early), true, "earlier stages still block approval");
assert.equal(fc.feeBlocksApproval(off), false);
for (const step of ["check_documents", "review_preferences", "contact_candidate", "review_introduction"])
  assert.equal(fc.advanceFeeBlocksReview(true, "contact_closure", "pending", "follow_up", step), false, "office processing continues: " + step);
const unpaid = { feeAmount: 5000, paymentStatus: "pending" }, paid = { feeAmount: 15000, paymentStatus: "verified" }, free = { feeAmount: 0, paymentStatus: "pending" };
assert.equal(fc.contactHeldForFee(on, unpaid, paid), true, "contacts held while either side is unpaid");
assert.equal(fc.contactHeldForFee(on, paid, unpaid), true);
assert.equal(fc.contactHeldForFee(on, paid, free), false, "released when both are paid or free");
assert.equal(fc.contactHeldForFee(early, unpaid, unpaid), false, "only the contact_closure stage holds contacts");
assert.equal(fc.contactHeldForFee(off, unpaid, unpaid), false, "nothing held when the switch is off");

const r = fs.readFileSync("backend/routes/matrimonial.ts", "utf8");
assert.ok(r.includes('contact:!feeHold&&meta.contactAccessStatus==="released"'), "request list hides contacts while fee is held");
assert.ok(r.includes("contact:contactRelease&&!feeHoldNow"), "acceptance response hides contacts while fee is held");
assert.equal((r.match(/mandatoryFeeOutstanding\(feeBlocksApproval\(/g) || []).length, 7, "all approval/visibility gates use the stage-aware rule");
const waiver = r.split('router.post("/:id/fee-waiver",requireFinanceAdmin')[1].split("const affidavit=")[0];
assert.ok(waiver.includes('pending.proposerId===user.id||pending.side===side'), "the decider must be a different person from the other side");
assert.ok(waiver.includes("const fee=balance.paid;"), "money already received is kept; only the balance is waived");
assert.ok(waiver.includes('"fee_waiver_proposed"') && waiver.includes('"fee_waiver_approved"') && waiver.includes('"fee_waiver_declined"'), "every step is audited");
assert.ok(waiver.includes("Resolve the pending receipt before waiving."), "no waiver over a pending receipt");
const acct = fs.readFileSync("backend/lib/matrimonialAccount.ts", "utf8");
assert.ok(acct.indexOf("two-person fee waiver") < acct.indexOf('if(role==="super_admin")return null;'), "even the Super Admin cannot make a case free alone");
const ui = fs.readFileSync("src/app/components/admin/MatrimonialFeePolicy.tsx", "utf8"), feeText = fs.readFileSync("src/app/components/admin/fees/shared.tsx", "utf8");
assert.ok(feeText.includes('contact_closure: "Before contacts are shared and the file is closed (recommended)"') && ui.includes('t.mandatoryAdvance ? t.advanceStage : "contact_closure"'), "the owner's stage is explained, recommended and offered first");
console.log("PASS: contact_closure stage (free processing, contacts and closure after payment) and two-person fee waiver.");
